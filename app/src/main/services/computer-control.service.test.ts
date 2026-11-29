import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComputerSettings } from '@luna/shared';
import { ComputerControl, type DesktopRuntime } from './computer-control.service';

const SHOT = {
  image: 'PNG',
  x: 0,
  y: 0,
  width: 800,
  height: 600,
  tree: '[1] Button "Save"',
  elements: 1,
};

function setup(settings: Partial<ComputerSettings> = {}, result: unknown = SHOT) {
  const runtime: DesktopRuntime = { request: vi.fn(async () => result), stop: vi.fn() };
  const onActive = vi.fn();
  const current: ComputerSettings = {
    enabled: true,
    level: 'balanced',
    noticeSeen: true,
    ...settings,
  };
  const onPointer = vi.fn();
  const control = new ComputerControl(runtime, () => current, onActive, onPointer);
  return { control, runtime, onActive, onPointer };
}

afterEach(() => vi.useRealTimers());

describe('ComputerControl', () => {
  it('sends the safety level with every request', async () => {
    const { control, runtime } = setup({ level: 'strict' });
    await control.click({ hwnd: 5, index: 2 }, {});
    expect(runtime.request).toHaveBeenCalledWith('click', { hwnd: 5, index: 2, guard: 'strict' });
  });

  it('returns the tree and the screenshot for a window state', async () => {
    const { control } = setup();
    const out = await control.state(7);
    expect((out[0] as { text: string }).text).toContain('[1] Button "Save"');
    expect(out[1]).toEqual({ type: 'image', data: 'PNG', mimeType: 'image/png' });
  });

  it('opens an app and reports its window', async () => {
    const win = {
      opened: 'Calculator',
      hwnd: 9,
      app: 'CalculatorApp',
      title: 'Calculator',
      x: 1,
      y: 2,
      width: 300,
      height: 500,
    };
    const { control, runtime } = setup({}, win);
    const out = await control.openApp('calc');
    expect(runtime.request).toHaveBeenCalledWith('open_app', { name: 'calc', guard: 'balanced' });
    expect((out[0] as { text: string }).text).toContain('hwnd 9 - CalculatorApp');
  });

  it('moves the pointer and tells the overlay where it landed', async () => {
    const { control, runtime, onPointer } = setup({}, { done: true, x: 40, y: 50 });
    await control.move({ x: 40, y: 50 });
    expect(runtime.request).toHaveBeenCalledWith('move', expect.objectContaining({ x: 40, y: 50 }));
    expect(onPointer).toHaveBeenCalledWith({ x: 40, y: 50, kind: 'move' });
  });

  it('closes a window and says when it stays open', async () => {
    const { control } = setup({}, { closed: false });
    const out = await control.closeWindow(5);
    expect((out[0] as { text: string }).text).toContain('still open');
  });

  it('refuses every action while switched off', async () => {
    const { control, runtime } = setup({ enabled: false });
    await expect(control.listApps()).rejects.toThrow('turned off');
    expect(runtime.request).not.toHaveBeenCalled();
  });

  it('stop cancels the runtime and refuses actions until the user writes again', async () => {
    const { control, runtime, onActive } = setup();
    await control.key('Enter');
    control.stop();
    expect(runtime.stop).toHaveBeenCalled();
    expect(onActive).toHaveBeenLastCalledWith(false);
    await expect(control.key('Enter')).rejects.toThrow('pressed stop');
    control.resume();
    await expect(control.key('Enter')).resolves.toBeDefined();
  });

  it('reports controlling while it works and a little after', async () => {
    vi.useFakeTimers();
    const { control, onActive } = setup();
    await control.screenshot();
    expect(onActive).toHaveBeenCalledWith(true);
    expect(control.isActive()).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(onActive).toHaveBeenLastCalledWith(false);
  });

  it('passes the runtime error on, such as a blocked app', async () => {
    const runtime: DesktopRuntime = {
      request: vi.fn(async () => {
        throw new Error('Blocked: keepass is a password manager.');
      }),
      stop: vi.fn(),
    };
    const control = new ComputerControl(runtime, () => ({
      enabled: true,
      level: 'balanced',
      noticeSeen: true,
    }));
    await expect(control.state(1)).rejects.toThrow('password manager');
  });
});
