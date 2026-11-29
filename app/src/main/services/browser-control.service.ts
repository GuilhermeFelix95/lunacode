import { realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import type { BrowserNavAction } from '@luna/shared';
import { buildSnapshot, type AxNode } from './browser-snapshot';
import { MAX_TABS, normalizeUrl, type BrowserTabs, type ViewState } from './browser.service';

/** What the agent tools need from a live page. */
export interface ControlledPage {
  load(url: string): void;
  navigate(action: BrowserNavAction): void;
  state(): ViewState;
  /** Sends one Chrome DevTools Protocol command to the page. */
  cdp(method: string, params?: Record<string, unknown>): Promise<unknown>;
  /** PNG of the visible page, base64. */
  screenshot(): Promise<string>;
  /** Messages of the JavaScript dialogs answered since the last call. */
  takeDialogs(): string[];
  setDialogAnswer(accept: boolean): void;
}

export type ToolContent =
  { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };

interface Remembered {
  url: string;
  refs: Map<string, number>;
}

const LOAD_TIMEOUT_MS = 15_000;
const POLL_MS = 100;
const MOUSE_TIMEOUT_MS = 1_000;
const WAIT_MAX_SECONDS = 30;
const WAIT_POLL_MS = 200;
const DRAG_STEPS = 8;

/** Scrolls the element into view, listens for a click on it and returns where its centre is. */
const ARM_AND_LOCATE = `function () {
  this.scrollIntoView({ block: 'center', inline: 'center' });
  this.__lunaHit = false;
  this.addEventListener('click', () => { this.__lunaHit = true; }, { once: true, capture: true });
  const r = this.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
}`;
const DISARM_AND_CHECK = `function () { const hit = this.__lunaHit === true; delete this.__lunaHit; return hit; }`;
const SELECT_OPTION = `function (wanted) {
  if (!(this instanceof HTMLSelectElement)) return 'not-select';
  const option = Array.from(this.options).find((o) => o.label.trim() === wanted || o.value === wanted);
  if (!option) return 'no-option';
  this.value = option.value;
  this.dispatchEvent(new Event('input', { bubbles: true }));
  this.dispatchEvent(new Event('change', { bubbles: true }));
  return 'ok';
}`;
const LOCATE = `function () {
  this.scrollIntoView({ block: 'center', inline: 'center' });
  const r = this.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
}`;
const DOM_CLICK = `function () { this.click(); }`;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    work.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

const obj = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};

/**
 * The actions an agent can take in a project's page. Refs come from the last snapshot and
 * stop working once the page navigates, so an agent never clicks something it has not seen.
 */
export class BrowserControl {
  private remembered: Remembered | null = null;

  constructor(
    private page: ControlledPage,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
    private readonly tabs?: BrowserTabs,
    /** The project folder: the only place an agent may pick files to upload from. */
    private readonly root?: string,
  ) {}

  async navigate(input: string): Promise<ToolContent[]> {
    const url = normalizeUrl(input);
    if (!url) throw new Error('Only http(s) addresses can be opened.');
    this.page.load(url);
    return this.afterLoad();
  }

  async history(action: BrowserNavAction): Promise<ToolContent[]> {
    this.page.navigate(action);
    return this.afterLoad();
  }

  async snapshot(): Promise<ToolContent[]> {
    await this.page.cdp('Accessibility.enable');
    const tree = obj(await this.page.cdp('Accessibility.getFullAXTree'));
    const nodes = Array.isArray(tree['nodes']) ? (tree['nodes'] as AxNode[]) : [];
    const { text, refs } = buildSnapshot(nodes, await this.frameTrees());
    const { url, title } = this.page.state();
    this.remembered = { url, refs };
    return [{ type: 'text', text: `Page: ${title || '(untitled)'} <${url}>\n${text}` }];
  }

  /** The accessibility trees of the iframes the page can see, which the main tree leaves out. */
  private async frameTrees(): Promise<{ url: string; nodes: AxNode[] }[]> {
    try {
      const tree = obj(obj(await this.page.cdp('Page.getFrameTree'))['frameTree']);
      const children = Array.isArray(tree['childFrames']) ? tree['childFrames'] : [];
      const out: { url: string; nodes: AxNode[] }[] = [];
      for (const child of children) {
        const frame = obj(obj(child)['frame']);
        const frameId = frame['id'];
        if (typeof frameId !== 'string') continue;
        const sub = obj(await this.page.cdp('Accessibility.getFullAXTree', { frameId }));
        const nodes = Array.isArray(sub['nodes']) ? (sub['nodes'] as AxNode[]) : [];
        out.push({ url: String(frame['url'] ?? ''), nodes });
      }
      return out;
    } catch {
      // A frame that cannot be read must not break reading the page.
      return [];
    }
  }

  async click(ref: string): Promise<ToolContent[]> {
    const backendNodeId = this.resolve(ref);
    const node = obj(await this.page.cdp('DOM.resolveNode', { backendNodeId }));
    const objectId = obj(node['object'])['objectId'];
    if (typeof objectId !== 'string') throw new Error('That element is gone. Take a new snapshot.');
    const call = async (functionDeclaration: string): Promise<unknown> =>
      obj(
        obj(
          await this.page.cdp('Runtime.callFunctionOn', {
            objectId,
            functionDeclaration,
            returnByValue: true,
          }),
        )['result'],
      )['value'];

    // A real mouse click (trusted event), like a person would make. It only reaches the page
    // while the panel is open, so it is checked and a DOM click stands in when it did not land.
    const at = obj(await call(ARM_AND_LOCATE));
    const { x, y } = at;
    if (typeof x === 'number' && typeof y === 'number' && x >= 0 && y >= 0) {
      try {
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'] as const)
          await withTimeout(
            this.page.cdp('Input.dispatchMouseEvent', {
              type,
              x,
              y,
              button: type === 'mouseMoved' ? 'none' : 'left',
              buttons: type === 'mousePressed' ? 1 : 0,
              clickCount: type === 'mouseMoved' ? 0 : 1,
            }),
            MOUSE_TIMEOUT_MS,
          );
      } catch {
        // Falls through to the DOM click below.
      }
    }
    const landed = (await call(DISARM_AND_CHECK)) === true;
    if (!landed) await call(DOM_CLICK);
    return await this.withDialogs([{ type: 'text', text: `Clicked ${ref}.` }]);
  }

  async type(ref: string, text: string, submit: boolean): Promise<ToolContent[]> {
    const backendNodeId = this.resolve(ref);
    await this.page.cdp('DOM.focus', { backendNodeId });
    await this.page.cdp('Input.insertText', { text });
    if (submit) {
      for (const type of ['keyDown', 'keyUp'] as const) {
        await this.page.cdp('Input.dispatchKeyEvent', {
          type,
          key: 'Enter',
          code: 'Enter',
          windowsVirtualKeyCode: 13,
          ...(type === 'keyDown' && { text: '\r' }),
        });
      }
    }
    return await this.withDialogs([
      { type: 'text', text: `Typed into ${ref}${submit ? ' and pressed Enter' : ''}.` },
    ]);
  }

  /** Moves the mouse over an element, so hover menus and tooltips show up. */
  async hover(ref: string): Promise<ToolContent[]> {
    const { x, y } = await this.locate(ref);
    await this.mouse({ type: 'mouseMoved', x, y, button: 'none' });
    return [{ type: 'text', text: `Hovering ${ref}.` }];
  }

  /** Presses on one element, drags to another and lets go, like a person would. */
  async drag(from: string, to: string): Promise<ToolContent[]> {
    const start = await this.locate(from);
    const end = await this.locate(to);
    await this.mouse({ type: 'mouseMoved', ...start, button: 'none' });
    await this.mouse({ type: 'mousePressed', ...start, button: 'left', buttons: 1, clickCount: 1 });
    for (let step = 1; step <= DRAG_STEPS; step++)
      await this.mouse({
        type: 'mouseMoved',
        x: Math.round(start.x + ((end.x - start.x) * step) / DRAG_STEPS),
        y: Math.round(start.y + ((end.y - start.y) * step) / DRAG_STEPS),
        button: 'left',
        buttons: 1,
      });
    await this.mouse({ type: 'mouseReleased', ...end, button: 'left', buttons: 0, clickCount: 1 });
    return this.withDialogs([{ type: 'text', text: `Dragged ${from} onto ${to}.` }]);
  }

  /** Scrolls an element into view and returns where its centre is. A target is a ref, or the visible text of a plain element. */
  private async locate(target: string): Promise<{ x: number; y: number }> {
    const ref = target;
    const objectId = /^@?e\d+$/.test(target)
      ? await this.refObject(target)
      : await this.textObject(target);
    const located = obj(
      await this.page.cdp('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: LOCATE,
        returnByValue: true,
      }),
    );
    const { x, y } = obj(obj(located['result'])['value']);
    if (typeof x !== 'number' || typeof y !== 'number' || x < 0 || y < 0)
      throw new Error(`${ref} is not on screen.`);
    return { x, y };
  }

  private async refObject(ref: string): Promise<string> {
    const backendNodeId = this.resolve(ref);
    const node = obj(await this.page.cdp('DOM.resolveNode', { backendNodeId }));
    const objectId = obj(node['object'])['objectId'];
    if (typeof objectId !== 'string') throw new Error('That element is gone. Take a new snapshot.');
    return objectId;
  }

  /** The innermost element whose text is exactly this, for things the snapshot gives no ref. */
  private async textObject(text: string): Promise<string> {
    const found = obj(
      await this.page.cdp('Runtime.evaluate', {
        expression: `(() => { const t = ${JSON.stringify(text)}; return Array.from(document.body.querySelectorAll('*')).find((e) => e.children.length === 0 && (e.textContent || '').trim() === t) || null; })()`,
      }),
    );
    const objectId = obj(found['result'])['objectId'];
    if (typeof objectId !== 'string') throw new Error(`No element with the text "${text}".`);
    return objectId;
  }

  private async mouse(params: Record<string, unknown>): Promise<void> {
    await withTimeout(this.page.cdp('Input.dispatchMouseEvent', params), MOUSE_TIMEOUT_MS).catch(
      () => {
        throw new Error(
          'The mouse could not reach the page. Open the Browser panel and try again.',
        );
      },
    );
  }

  /** Fills a file input with a file of the project, as if it had been chosen in the dialog. */
  async upload(ref: string, file: string): Promise<ToolContent[]> {
    const path = this.projectFile(file);
    const backendNodeId = this.resolve(ref);
    await this.page.cdp('DOM.setFileInputFiles', { files: [path], backendNodeId });
    return [{ type: 'text', text: `Chose ${file} in ${ref}.` }];
  }

  /** The real path of a file inside the project folder; anything else is refused. */
  private projectFile(file: string): string {
    if (!this.root) throw new Error('Uploads are not available.');
    const outside = (from: string, to: string): boolean => {
      const rel = relative(from, to);
      return rel === '' || rel.startsWith('..') || isAbsolute(rel);
    };
    const refuse = (): Error => new Error('Only files inside the project folder can be uploaded.');
    const wanted = resolve(this.root, file);
    if (outside(resolve(this.root), wanted)) throw refuse();
    let path: string;
    try {
      path = realpathSync(wanted);
    } catch {
      throw new Error(`There is no file "${file}" in the project.`);
    }
    if (outside(realpathSync(this.root), path)) throw refuse();
    return path;
  }

  /** Picks an option of a dropdown (select) by its text or value. */
  async select(ref: string, option: string): Promise<ToolContent[]> {
    const backendNodeId = this.resolve(ref);
    const node = obj(await this.page.cdp('DOM.resolveNode', { backendNodeId }));
    const objectId = obj(node['object'])['objectId'];
    if (typeof objectId !== 'string') throw new Error('That element is gone. Take a new snapshot.');
    const out = obj(
      await this.page.cdp('Runtime.callFunctionOn', {
        objectId,
        functionDeclaration: SELECT_OPTION,
        arguments: [{ value: option }],
        returnByValue: true,
      }),
    );
    const status = obj(out['result'])['value'];
    if (status === 'not-select') throw new Error(`${ref} is not a dropdown.`);
    if (status === 'no-option') throw new Error(`The dropdown has no option "${option}".`);
    return this.withDialogs([{ type: 'text', text: `Selected "${option}" in ${ref}.` }]);
  }

  /** Waits for text to show up or disappear, or just for some seconds, then reads the page. */
  async wait(opts: { text?: string; textGone?: string; seconds?: number }): Promise<ToolContent[]> {
    const { text, textGone } = opts;
    const watching = Boolean(text || textGone);
    const limitMs =
      Math.min(Math.max(opts.seconds ?? (watching ? 10 : 1), 0), WAIT_MAX_SECONDS) * 1000;
    const ready = async (): Promise<boolean> => {
      const body = await this.pageText();
      return (!text || body.includes(text)) && (!textGone || !body.includes(textGone));
    };
    let waited = 0;
    while (waited < limitMs && !(watching && (await ready()))) {
      await this.sleep(WAIT_POLL_MS);
      waited += WAIT_POLL_MS;
    }
    if (watching && !(await ready()))
      throw new Error('Timed out waiting for the page to show the expected text.');
    return this.snapshot();
  }

  private async pageText(): Promise<string> {
    const result = obj(
      await this.page.cdp('Runtime.evaluate', {
        expression: "document.body ? document.body.innerText : ''",
        returnByValue: true,
      }),
    );
    const value = obj(result['result'])['value'];
    return typeof value === 'string' ? value : '';
  }

  async listTabs(): Promise<ToolContent[]> {
    const { tabs, active } = this.tabsApi().list();
    const lines = tabs.map(
      (t) =>
        `${t.id === active ? '*' : '-'} Tab ${t.id}: ${t.title || '(untitled)'} <${t.url || 'blank'}>`,
    );
    return [{ type: 'text', text: lines.join('\n') }];
  }

  async openTab(url?: string): Promise<ToolContent[]> {
    const tabs = this.tabsApi();
    if (!(await tabs.open(url)))
      throw new Error(
        `Could not open a tab: at most ${MAX_TABS} tabs, and only http(s) addresses.`,
      );
    return this.switched('Opened a new tab', Boolean(url));
  }

  async selectTab(id: number): Promise<ToolContent[]> {
    if (!(await this.tabsApi().select(id))) throw new Error(`There is no tab ${id}.`);
    return this.switched(`Switched to tab ${id}`, false);
  }

  async closeTab(id: number): Promise<ToolContent[]> {
    const tabs = this.tabsApi();
    if (!(await tabs.close(id))) throw new Error(`There is no tab ${id}.`);
    this.page = tabs.page();
    this.remembered = null;
    return [{ type: 'text', text: `Closed tab ${id}.` }];
  }

  async screenshot(): Promise<ToolContent[]> {
    return [{ type: 'image', data: await this.page.screenshot(), mimeType: 'image/png' }];
  }

  /** Chooses how later JavaScript dialogs (alert, confirm) are answered on this page. */
  dialogs(answer: 'accept' | 'dismiss'): ToolContent[] {
    this.page.setDialogAnswer(answer === 'accept');
    return [
      {
        type: 'text',
        text: `JavaScript dialogs will be ${answer === 'accept' ? 'accepted' : 'dismissed'}.`,
      },
    ];
  }

  /** Dialogs are answered for the agent so the page never stays blocked; this tells it what they said. */
  private async withDialogs(content: ToolContent[]): Promise<ToolContent[]> {
    await this.sleep(POLL_MS);
    const dialogs = this.page.takeDialogs();
    if (dialogs.length === 0) return content;
    return [...content, { type: 'text', text: `Dialogs: ${dialogs.join(' | ')}` }];
  }

  private tabsApi(): BrowserTabs {
    if (!this.tabs) throw new Error('Tabs are not available.');
    return this.tabs;
  }

  /** The active page changed: act on it from now on and drop refs of the old one. */
  private async switched(what: string, loading: boolean): Promise<ToolContent[]> {
    this.page = this.tabsApi().page();
    this.remembered = null;
    if (loading) return this.afterLoad();
    const { url, title } = this.page.state();
    return [{ type: 'text', text: `${what}: ${title || '(untitled)'} <${url || 'blank'}>.` }];
  }

  private resolve(ref: string): number {
    const key = ref.replace(/^@/, '');
    const known = this.remembered;
    if (!known) throw new Error('Take a snapshot first; refs come from it.');
    if (known.url !== this.page.state().url)
      throw new Error('The page changed since the last snapshot. Take a new snapshot.');
    const id = known.refs.get(key);
    if (id === undefined) throw new Error(`Unknown ref ${ref}. Take a new snapshot.`);
    return id;
  }

  private async afterLoad(): Promise<ToolContent[]> {
    this.remembered = null;
    await this.sleep(POLL_MS);
    for (let waited = 0; this.page.state().loading && waited < LOAD_TIMEOUT_MS; waited += POLL_MS)
      await this.sleep(POLL_MS);
    const { url, title, failed } = this.page.state();
    return [
      {
        type: 'text',
        text: failed ? `Could not load <${url}>.` : `Now at ${title || '(untitled)'} <${url}>.`,
      },
    ];
  }
}
