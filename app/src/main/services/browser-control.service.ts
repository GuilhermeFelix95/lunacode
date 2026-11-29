import type { BrowserNavAction } from '@luna/shared';
import { buildSnapshot, type AxNode } from './browser-snapshot';
import { normalizeUrl, type ViewState } from './browser.service';

/** What the agent tools need from a live page. */
export interface ControlledPage {
  load(url: string): void;
  navigate(action: BrowserNavAction): void;
  state(): ViewState;
  /** Sends one Chrome DevTools Protocol command to the page. */
  cdp(method: string, params?: Record<string, unknown>): Promise<unknown>;
  /** PNG of the visible page, base64. */
  screenshot(): Promise<string>;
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

/** Scrolls the element into view, listens for a click on it and returns where its centre is. */
const ARM_AND_LOCATE = `function () {
  this.scrollIntoView({ block: 'center', inline: 'center' });
  this.__lunaHit = false;
  this.addEventListener('click', () => { this.__lunaHit = true; }, { once: true, capture: true });
  const r = this.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
}`;
const DISARM_AND_CHECK = `function () { const hit = this.__lunaHit === true; delete this.__lunaHit; return hit; }`;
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
    private readonly page: ControlledPage,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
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
    const { text, refs } = buildSnapshot(nodes);
    const { url, title } = this.page.state();
    this.remembered = { url, refs };
    return [{ type: 'text', text: `Page: ${title || '(untitled)'} <${url}>\n${text}` }];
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
    return [{ type: 'text', text: `Clicked ${ref}.` }];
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
    return [{ type: 'text', text: `Typed into ${ref}${submit ? ' and pressed Enter' : ''}.` }];
  }

  async screenshot(): Promise<ToolContent[]> {
    return [{ type: 'image', data: await this.page.screenshot(), mimeType: 'image/png' }];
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
