import { createHash } from 'node:crypto';
import type {
  BrowserBounds,
  BrowserNavAction,
  BrowserState,
  BrowserTab,
  BrowserTabAction,
} from '@luna/shared';

/** What a live page reports; the service adds the project it belongs to. */
export type ViewState = Omit<BrowserState, 'cwd' | 'tabs' | 'activeTab'>;

/** What the agent tools need to manage a project's tabs. */
export interface BrowserTabs {
  list(): { tabs: BrowserTab[]; active: number };
  /** Opens a tab (blank without an address) and switches to it. False at the limit or for a bad address. */
  open(url?: string): Promise<boolean>;
  select(id: number): Promise<boolean>;
  close(id: number): Promise<boolean>;
  /** The page of the active tab. */
  page(): Pick<
    BrowserViewHandle,
    'load' | 'navigate' | 'state' | 'cdp' | 'screenshot' | 'takeDialogs' | 'setDialogAnswer'
  >;
}

/** One page in its own process. The Electron side implements it; the service only decides when it lives. */
export interface BrowserViewHandle {
  load(url: string): void;
  setBounds(bounds: BrowserBounds): void;
  navigate(action: BrowserNavAction): void;
  state(): ViewState;
  getScroll(): Promise<number>;
  /** Applied once the page finishes loading. */
  setScroll(y: number): void;
  onChange(listener: () => void): void;
  /** Sends one Chrome DevTools Protocol command to the page. */
  cdp(method: string, params?: Record<string, unknown>): Promise<unknown>;
  /** PNG of the visible page, base64. */
  screenshot(): Promise<string>;
  /** Messages of the JavaScript dialogs (alert, confirm, prompt) answered since the last call. */
  takeDialogs(): string[];
  /** Whether later dialogs are accepted (OK) or dismissed (Cancel). Accepted by default. */
  setDialogAnswer(accept: boolean): void;
  destroy(): void;
}

export interface BrowserDeps {
  createView(partition: string): BrowserViewHandle;
  onState(state: BrowserState): void;
  now?(): number;
}

/** A page an agent used this recently is kept alive when its panel closes. */
const AGENT_GRACE_MS = 5 * 60_000;
// Real size, so clicks and screenshots work, placed beyond the window edge so nothing shows.
const OFFSCREEN: BrowserBounds = { x: -4000, y: 0, width: 1000, height: 700 };

const SCROLL_TIMEOUT_MS = 1_000;

/** At most this many tabs per project; only the active one has a live page. */
export const MAX_TABS = 8;

interface TabRec extends BrowserTab {
  scrollY: number;
}

interface TabGroup {
  list: TabRec[];
  active: number;
  next: number;
}

const SCHEME = /^[a-z][a-z\d+.-]*:\/\//i;
const LOCAL_HOST = /^(localhost|127(\.\d{1,3}){3}|\[::1\])(:\d+)?([/?#]|$)/i;

/** Turns what the user typed into an http(s) address, or null when it is not one. */
export function normalizeUrl(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const typedScheme = SCHEME.test(text);
  const local = LOCAL_HOST.test(text);
  try {
    const url = new URL(typedScheme ? text : `${local ? 'http' : 'https'}://${text}`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    // A bare word such as "hello" is not an address.
    return typedScheme || local || url.hostname.includes('.') ? url.href : null;
  } catch {
    return null;
  }
}

/** Each project gets its own cookie jar, kept between runs and never shared with the user's browser. */
export function partitionFor(cwd: string): string {
  return `persist:luna-browser-${createHash('sha1').update(cwd).digest('hex').slice(0, 16)}`;
}

/**
 * Tabs per project, of which only the active one has a page. A page only exists while its
 * panel is shown or an agent uses it: hiding or switching away frees the renderer process
 * and keeps the address and scroll, so coming back resumes there.
 */
export class BrowserService {
  private readonly live = new Map<string, BrowserViewHandle>();
  private readonly groups = new Map<string, TabGroup>();
  private readonly bounds = new Map<string, BrowserBounds>();
  private readonly agentUse = new Map<string, number>();
  private readonly visible = new Set<string>();

  constructor(private readonly deps: BrowserDeps) {}

  show(cwd: string, bounds: BrowserBounds): BrowserState {
    this.visible.add(cwd);
    this.bounds.set(cwd, bounds);
    this.open(cwd).setBounds(bounds);
    return this.stateOf(cwd);
  }

  /** The page an agent works in. It is created out of sight when the panel is closed. */
  pageForAgent(cwd: string): BrowserViewHandle {
    this.agentUse.set(cwd, this.now());
    return this.open(cwd, OFFSCREEN);
  }

  setBounds(cwd: string, bounds: BrowserBounds): void {
    // A late resize from a panel that already closed must not bring the page back on screen.
    if (!this.visible.has(cwd)) return;
    this.bounds.set(cwd, bounds);
    this.live.get(cwd)?.setBounds(bounds);
  }

  navigate(cwd: string, input: string): boolean {
    const url = normalizeUrl(input);
    const view = this.live.get(cwd);
    if (!url || !view) return false;
    view.load(url);
    return true;
  }

  nav(cwd: string, action: BrowserNavAction): void {
    this.live.get(cwd)?.navigate(action);
  }

  async hide(cwd: string): Promise<void> {
    this.visible.delete(cwd);
    const view = this.live.get(cwd);
    if (!view) return;
    if (this.now() - (this.agentUse.get(cwd) ?? -Infinity) < AGENT_GRACE_MS) {
      view.setBounds(OFFSCREEN);
      return;
    }
    await this.park(cwd);
  }

  async tab(cwd: string, action: BrowserTabAction, id?: number, url?: string): Promise<boolean> {
    if (action === 'new') return this.newTab(cwd, url);
    if (id === undefined) return false;
    return action === 'select' ? this.selectTab(cwd, id) : this.closeTab(cwd, id);
  }

  /** Tab operations for the agent tools of one project. */
  tabsFor(cwd: string): BrowserTabs {
    return {
      list: () => {
        const state = this.stateOf(cwd);
        return { tabs: state.tabs, active: state.activeTab };
      },
      open: (url) => this.newTab(cwd, url),
      select: (id) => this.selectTab(cwd, id),
      close: (id) => this.closeTab(cwd, id),
      page: () => this.pageForAgent(cwd),
    };
  }

  /** Forgets agent use and frees every page that was only kept alive for an agent. */
  async releaseAgentPages(): Promise<void> {
    this.agentUse.clear();
    for (const cwd of [...this.live.keys()]) if (!this.visible.has(cwd)) await this.hide(cwd);
  }

  hideAll(): void {
    for (const view of this.live.values()) view.destroy();
    this.live.clear();
    this.visible.clear();
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private group(cwd: string): TabGroup {
    let group = this.groups.get(cwd);
    if (!group) {
      group = { list: [{ id: 1, url: '', title: '', scrollY: 0 }], active: 1, next: 2 };
      this.groups.set(cwd, group);
    }
    return group;
  }

  private activeRec(cwd: string): TabRec {
    const group = this.group(cwd);
    return group.list.find((t) => t.id === group.active) ?? group.list[0]!;
  }

  /** Frees the active tab's page, remembering where it stopped. */
  private async park(cwd: string): Promise<void> {
    const view = this.live.get(cwd);
    if (!view) return;
    this.live.delete(cwd);
    const rec = this.activeRec(cwd);
    const { url, title } = view.state();
    // A page that never loaded cannot answer, so do not wait on it for long.
    const scrollY = url
      ? await Promise.race([
          view.getScroll().catch(() => 0),
          new Promise<number>((resolve) => setTimeout(() => resolve(0), SCROLL_TIMEOUT_MS)),
        ])
      : 0;
    view.destroy();
    if (url) Object.assign(rec, { url, title, scrollY });
  }

  private boundsFor(cwd: string): BrowserBounds {
    return this.visible.has(cwd) ? (this.bounds.get(cwd) ?? OFFSCREEN) : OFFSCREEN;
  }

  private async newTab(cwd: string, input?: string): Promise<boolean> {
    const group = this.group(cwd);
    const url = input ? normalizeUrl(input) : '';
    if (url === null || group.list.length >= MAX_TABS) return false;
    await this.park(cwd);
    const rec: TabRec = { id: group.next++, url: '', title: '', scrollY: 0 };
    group.list.push(rec);
    group.active = rec.id;
    const view = this.open(cwd, this.boundsFor(cwd));
    if (url) view.load(url);
    this.deps.onState(this.stateOf(cwd));
    return true;
  }

  private async selectTab(cwd: string, id: number): Promise<boolean> {
    const group = this.group(cwd);
    if (!group.list.some((t) => t.id === id)) return false;
    if (group.active !== id) {
      await this.park(cwd);
      group.active = id;
      this.open(cwd, this.boundsFor(cwd));
      this.deps.onState(this.stateOf(cwd));
    }
    return true;
  }

  private async closeTab(cwd: string, id: number): Promise<boolean> {
    const group = this.group(cwd);
    const at = group.list.findIndex((t) => t.id === id);
    if (at < 0) return false;
    if (group.active === id) {
      await this.park(cwd);
      group.list.splice(at, 1);
      // The last tab is replaced by a blank one: a project always has a tab.
      if (group.list.length === 0)
        group.list.push({ id: group.next++, url: '', title: '', scrollY: 0 });
      group.active = (group.list[Math.min(at, group.list.length - 1)] ?? group.list[0]!).id;
      this.open(cwd, this.boundsFor(cwd));
    } else {
      group.list.splice(at, 1);
    }
    this.deps.onState(this.stateOf(cwd));
    return true;
  }

  private open(cwd: string, bounds?: BrowserBounds): BrowserViewHandle {
    let view = this.live.get(cwd);
    if (!view) {
      view = this.deps.createView(partitionFor(cwd));
      view.onChange(() => this.deps.onState(this.stateOf(cwd)));
      this.live.set(cwd, view);
      if (bounds) view.setBounds(bounds);
      const saved = this.activeRec(cwd);
      if (saved.url) {
        view.setScroll(saved.scrollY);
        view.load(saved.url);
      }
    }
    return view;
  }

  private stateOf(cwd: string): BrowserState {
    const group = this.group(cwd);
    const rec = this.activeRec(cwd);
    const view = this.live.get(cwd);
    const current: ViewState = view?.state() ?? {
      url: rec.url,
      title: rec.title,
      canGoBack: false,
      canGoForward: false,
      loading: false,
      failed: false,
    };
    return {
      cwd,
      ...current,
      activeTab: group.active,
      tabs: group.list.map((t) =>
        t.id === group.active
          ? { id: t.id, title: current.title, url: current.url }
          : { id: t.id, title: t.title, url: t.url },
      ),
    };
  }
}
