import type { ComputerSettings } from '@luna/shared';
import type { ToolContent } from './browser-control.service';

/** What the control needs from the native runtime. */
export interface DesktopRuntime {
  request(cmd: string, args?: Record<string, unknown>, timeoutMs?: number): Promise<unknown>;
  stop(): void;
}

/** How long Luna keeps showing "controlling" after the last action, so the border does not flicker. */
const LINGER_MS = 4_000;

const OFF_MESSAGE =
  'The user turned off agent control of the computer. Ask them to turn it back on in Luna settings.';
const STOPPED_MESSAGE =
  'The user pressed stop. Do not continue controlling the computer; ask what they want before trying again.';

interface Shot {
  image: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface WindowInfo {
  hwnd: number;
  pid: number;
  app: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  focused: boolean;
}

/** Where the agent's cursor went, so the overlay can show it. */
export interface PointerEvent {
  x: number;
  y: number;
  kind: 'move' | 'click' | 'scroll' | 'drag';
  fromX?: number;
  fromY?: number;
}

interface Landed {
  x: number;
  y: number;
  fromX?: number;
  fromY?: number;
}

/** A point given as an element index of the last state, or as pixels. */
export interface PointArgs {
  [key: string]: unknown;
  hwnd?: number;
  index?: number;
  x?: number;
  y?: number;
}

const png = (shot: Shot): ToolContent => ({
  type: 'image',
  data: shot.image,
  mimeType: 'image/png',
});

const say = (text: string): ToolContent[] => [{ type: 'text', text }];

/**
 * What agents can do on the desktop. Every action first checks that control is on and was not
 * stopped, tells the UI that Luna is controlling, and runs the safety level the user chose.
 */
export class ComputerControl {
  private halted = false;
  private active = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly runtime: DesktopRuntime,
    private readonly settings: () => ComputerSettings,
    private readonly onActive: (active: boolean) => void = () => undefined,
    private readonly onPointer: (event: PointerEvent) => void = () => undefined,
  ) {}

  isActive(): boolean {
    return this.active;
  }

  /** The user's stop: cancels what is running and refuses further actions until they write again. */
  stop(): void {
    this.halted = true;
    this.runtime.stop();
    this.setActive(false);
  }

  /** Called when the user sends a new message: they are back in charge, so agents may continue. */
  resume(): void {
    this.halted = false;
  }

  async listApps(): Promise<ToolContent[]> {
    const apps = await this.run<{ pid: number; app: string; windows: number }[]>('list_apps');
    if (apps.length === 0) return say('No apps with a window are open.');
    return say(apps.map((a) => `${a.app} (pid ${a.pid}, ${a.windows} window(s))`).join('\n'));
  }

  async listWindows(): Promise<ToolContent[]> {
    const windows = await this.run<WindowInfo[]>('list_windows');
    if (windows.length === 0) return say('No windows are open.');
    return say(
      windows
        .map(
          (w) =>
            `hwnd ${w.hwnd} - ${w.app} "${w.title}" at ${w.x},${w.y} ${w.width}x${w.height}` +
            `${w.minimized ? ' [minimized]' : ''}${w.focused ? ' [focused]' : ''}`,
        )
        .join('\n'),
    );
  }

  async openApp(name: string): Promise<ToolContent[]> {
    const w = await this.run<WindowInfo & { opened: string }>('open_app', { name });
    return say(
      `Opened ${w.opened}: hwnd ${w.hwnd} - ${w.app} "${w.title}" at ${w.x},${w.y} ${w.width}x${w.height}`,
    );
  }

  async state(hwnd: number): Promise<ToolContent[]> {
    const state = await this.run<Shot & { tree: string; elements: number }>('state', { hwnd });
    return [
      ...say(
        `Window ${hwnd}, ${state.width}x${state.height} px. Element numbers below are valid only until the next state of this window.\n\n${state.tree || '(no elements)'}`,
      ),
      png(state),
    ];
  }

  async screenshot(hwnd?: number): Promise<ToolContent[]> {
    const shot = await this.run<Shot>('screenshot', hwnd === undefined ? {} : { hwnd });
    const where =
      hwnd === undefined
        ? `Whole screen, ${shot.width}x${shot.height} px, top-left at ${shot.x},${shot.y}. Pixels in this image are screen coordinates minus that origin.`
        : `Window ${hwnd}, ${shot.width}x${shot.height} px. Pixels in this image are the x and y to use with this hwnd.`;
    return [...say(where), png(shot)];
  }

  async click(
    point: PointArgs,
    options: { button?: string; count?: number },
  ): Promise<ToolContent[]> {
    this.point('click', await this.run<Landed>('click', { ...point, ...options }));
    return say('Clicked.');
  }

  async move(point: PointArgs): Promise<ToolContent[]> {
    this.point('move', await this.run<Landed>('move', point));
    return say('Moved the pointer.');
  }

  async type(point: PointArgs & { text: string }): Promise<ToolContent[]> {
    await this.run('type', point);
    return say('Typed.');
  }

  async key(keys: string, hwnd?: number): Promise<ToolContent[]> {
    await this.run('key', { keys, ...(hwnd !== undefined && { hwnd }) });
    return say(`Pressed ${keys}.`);
  }

  async closeWindow(hwnd: number): Promise<ToolContent[]> {
    const r = await this.run<{ closed: boolean }>('close_window', { hwnd });
    return say(
      r.closed
        ? 'Window closed.'
        : 'Asked the window to close, but it is still open (it may be asking to save). Call computer_get_state to see.',
    );
  }

  async scroll(point: PointArgs, dx: number, dy: number): Promise<ToolContent[]> {
    this.point('scroll', await this.run<Landed>('scroll', { ...point, dx, dy }));
    return say('Scrolled.');
  }

  async drag(
    from: { x: number; y: number },
    to: { x: number; y: number },
    hwnd?: number,
  ): Promise<ToolContent[]> {
    const landed = await this.run<Landed>('drag', {
      ...from,
      toX: to.x,
      toY: to.y,
      ...(hwnd !== undefined && { hwnd }),
    });
    this.point('drag', landed);
    return say('Dragged.');
  }

  private point(kind: PointerEvent['kind'], landed: Landed): void {
    if (typeof landed?.x === 'number' && typeof landed.y === 'number') {
      const { x, y, fromX, fromY } = landed;
      this.onPointer({
        x,
        y,
        kind,
        ...(fromX !== undefined && fromY !== undefined && { fromX, fromY }),
      });
    }
  }

  private async run<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
    const settings = this.settings();
    if (!settings.enabled) throw new Error(OFF_MESSAGE);
    if (this.halted) throw new Error(STOPPED_MESSAGE);
    this.setActive(true);
    try {
      return (await this.runtime.request(cmd, { ...args, guard: settings.level })) as T;
    } catch (error) {
      if (this.halted) throw new Error(STOPPED_MESSAGE, { cause: error });
      throw error;
    } finally {
      this.linger();
    }
  }

  private linger(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.setActive(false), LINGER_MS);
  }

  private setActive(active: boolean): void {
    if (!active) clearTimeout(this.timer);
    if (this.active === active) return;
    this.active = active;
    this.onActive(active);
  }
}
