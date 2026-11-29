import { createHash } from 'node:crypto';
import type { BrowserBounds, BrowserNavAction, BrowserState } from '@luna/shared';

/** What a live page reports; the service adds the project it belongs to. */
export type ViewState = Omit<BrowserState, 'cwd'>;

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

interface Saved {
  url: string;
  scrollY: number;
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
 * One page per project. A page only exists while its panel is shown: hiding it frees the
 * renderer process and keeps the address and scroll, so showing it again resumes there.
 */
export class BrowserService {
  private readonly live = new Map<string, BrowserViewHandle>();
  private readonly saved = new Map<string, Saved>();
  private readonly agentUse = new Map<string, number>();
  private readonly visible = new Set<string>();

  constructor(private readonly deps: BrowserDeps) {}

  show(cwd: string, bounds: BrowserBounds): BrowserState {
    this.visible.add(cwd);
    this.open(cwd).setBounds(bounds);
    return this.stateOf(cwd);
  }

  /** The page an agent works in. It is created out of sight when the panel is closed. */
  pageForAgent(cwd: string): BrowserViewHandle {
    this.agentUse.set(cwd, this.now());
    return this.open(cwd, OFFSCREEN);
  }

  setBounds(cwd: string, bounds: BrowserBounds): void {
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
    this.live.delete(cwd);
    const url = view.state().url;
    const scrollY = await view.getScroll().catch(() => 0);
    view.destroy();
    if (url) this.saved.set(cwd, { url, scrollY });
  }

  /** Forgets agent use and frees every page that was only kept alive for an agent. */
  async releaseAgentPages(): Promise<void> {
    this.agentUse.clear();
    for (const cwd of [...this.live.keys()]) if (!this.visible.has(cwd)) await this.hide(cwd);
  }

  hideAll(): void {
    for (const view of this.live.values()) view.destroy();
    this.live.clear();
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private open(cwd: string, bounds?: BrowserBounds): BrowserViewHandle {
    let view = this.live.get(cwd);
    if (!view) {
      view = this.deps.createView(partitionFor(cwd));
      view.onChange(() => this.deps.onState(this.stateOf(cwd)));
      this.live.set(cwd, view);
      if (bounds) view.setBounds(bounds);
      const saved = this.saved.get(cwd);
      if (saved) {
        view.setScroll(saved.scrollY);
        view.load(saved.url);
      }
    }
    return view;
  }

  private stateOf(cwd: string): BrowserState {
    const view = this.live.get(cwd);
    return {
      cwd,
      ...(view?.state() ?? {
        url: '',
        title: '',
        canGoBack: false,
        canGoForward: false,
        loading: false,
        failed: false,
      }),
    };
  }
}
