import { afterEach, describe, expect, it, vi } from 'vitest';
import { ComputerRuntime, type RuntimeProcess } from './computer-runtime.service';

function fakeProcess() {
  let line: (l: string) => void = () => undefined;
  let exit: () => void = () => undefined;
  const written: string[] = [];
  const proc: RuntimeProcess = {
    write: (l) => written.push(l),
    onLine: (l) => (line = l),
    onExit: (l) => (exit = l),
    kill: vi.fn(),
  };
  return {
    proc,
    written,
    reply: (v: unknown) => line(JSON.stringify(v)),
    raw: (s: string) => line(s),
    die: () => exit(),
  };
}

afterEach(() => vi.useRealTimers());

describe('ComputerRuntime', () => {
  it('starts on the first request and matches replies by id', async () => {
    const f = fakeProcess();
    const spawn = vi.fn(() => f.proc);
    const runtime = new ComputerRuntime(spawn);
    expect(spawn).not.toHaveBeenCalled();
    const a = runtime.request('list_apps');
    const b = runtime.request('click', { x: 1 });
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(JSON.parse(f.written[1] ?? '')).toMatchObject({ cmd: 'click', x: 1 });
    const ids = f.written.map((w) => (JSON.parse(w) as { id: number }).id);
    f.reply({ id: ids[1], ok: true, result: 'two' });
    f.reply({ id: ids[0], ok: true, result: 'one' });
    expect(await a).toBe('one');
    expect(await b).toBe('two');
  });

  it('rejects with the runtime error and ignores garbage lines', async () => {
    const f = fakeProcess();
    const runtime = new ComputerRuntime(() => f.proc);
    const p = runtime.request('state');
    const caught = expect(p).rejects.toThrow('password manager');
    f.raw('not json');
    const id = (JSON.parse(f.written[0] ?? '') as { id: number }).id;
    f.reply({ id, ok: false, error: 'Blocked: x is a password manager.' });
    await caught;
  });

  it('fails what is waiting when the process dies, and starts a new one next time', async () => {
    const first = fakeProcess();
    const second = fakeProcess();
    const spawn = vi.fn().mockReturnValueOnce(first.proc).mockReturnValueOnce(second.proc);
    const runtime = new ComputerRuntime(spawn);
    const p = runtime.request('list_apps');
    const caught = expect(p).rejects.toThrow();
    first.die();
    await caught;
    void runtime.request('list_apps').catch(() => undefined);
    expect(spawn).toHaveBeenCalledTimes(2);
  });

  it('stop kills the process and fails pending requests', async () => {
    const f = fakeProcess();
    const runtime = new ComputerRuntime(() => f.proc);
    const p = runtime.request('drag');
    const caught = expect(p).rejects.toThrow();
    runtime.stop();
    expect(f.proc.kill).toHaveBeenCalled();
    await caught;
  });

  it('times out a request that is never answered', async () => {
    vi.useFakeTimers();
    const f = fakeProcess();
    const runtime = new ComputerRuntime(() => f.proc);
    const p = runtime.request('state', {}, 1000);
    const caught = expect(p).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(1001);
    await caught;
  });
});
