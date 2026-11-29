import { describe, expect, it, vi } from 'vitest';
import {
  detectShells,
  TerminalService,
  type PtyProcess,
  type ShellDefinition,
  type TerminalDeps,
} from './terminal.service';

function fakePty(pid = 1) {
  let onData: (d: string) => void = () => undefined;
  let onExit: (e: { exitCode: number }) => void = () => undefined;
  const pty: PtyProcess = {
    pid,
    onData: (l) => (onData = l),
    onExit: (l) => (onExit = l),
    write: vi.fn(),
    resize: vi.fn(),
    kill: vi.fn(),
  };
  return { pty, emit: (d: string) => onData(d), exit: (exitCode: number) => onExit({ exitCode }) };
}

const SHELLS: ShellDefinition[] = [
  { id: 'powershell', name: 'PowerShell', command: 'ps.exe', args: ['-NoLogo'] },
  { id: 'cmd', name: 'Command Prompt', command: 'cmd.exe', args: [] },
];

function setup(overrides: Partial<TerminalDeps> = {}) {
  const fake = fakePty();
  const deps: TerminalDeps = {
    spawn: vi.fn(() => fake.pty),
    shells: () => SHELLS,
    hasChildren: vi.fn(async () => false),
    onData: vi.fn(),
    onExit: vi.fn(),
    env: { PATH: 'x', EMPTY: undefined },
    ...overrides,
  };
  return { service: new TerminalService(deps), deps, fake };
}

describe('detectShells', () => {
  const exists = (present: string[]) => (file: string) =>
    present.some((p) => file.replace(/\\/g, '/').endsWith(p));

  it('finds Windows shells on PATH and skips the WSL bash in System32', () => {
    const found = detectShells(
      'win32',
      'C:\\Windows\\System32;C:\\Git\\bin',
      exists(['System32/powershell.exe', 'System32/bash.exe', 'Git/bin/bash.exe']),
    );
    expect(found.map((s) => s.id)).toEqual(['powershell', 'bash']);
    expect(found[1]?.command.replace(/\\/g, '/')).toContain('Git/bin/bash.exe');
  });

  it('returns nothing when no shell is on PATH', () => {
    expect(detectShells('linux', '/usr/bin', () => false)).toEqual([]);
  });
});

describe('TerminalService', () => {
  it('spawns the requested shell in the folder with a color-capable env', () => {
    const { service, deps } = setup();
    const result = service.create({ cwd: '/p', shellId: 'cmd', cols: 100, rows: 30 });
    expect(result.shellName).toBe('Command Prompt');
    expect(deps.spawn).toHaveBeenCalledWith(
      'cmd.exe',
      [],
      expect.objectContaining({
        cwd: '/p',
        cols: 100,
        rows: 30,
        env: expect.objectContaining({ PATH: 'x', TERM: 'xterm-256color' }),
      }),
    );
    expect(vi.mocked(deps.spawn).mock.calls[0]?.[2].env).not.toHaveProperty('EMPTY');
  });

  it('falls back to the first shell and fails when there is none', () => {
    const { service } = setup();
    expect(service.create({ cwd: '/p', shellId: 'nope', cols: 80, rows: 24 }).shellName).toBe(
      'PowerShell',
    );
    expect(() =>
      setup({ shells: () => [] }).service.create({ cwd: '/p', cols: 80, rows: 24 }),
    ).toThrow('No shell');
  });

  it('forwards output, input, resize and exit tagged with the terminal id', () => {
    const { service, deps, fake } = setup();
    const { id } = service.create({ cwd: '/p', cols: 80, rows: 24 });
    fake.emit('hi');
    expect(deps.onData).toHaveBeenCalledWith({ id, data: 'hi' });
    service.write(id, 'ls\r');
    expect(fake.pty.write).toHaveBeenCalledWith('ls\r');
    service.resize(id, 120, 40);
    expect(fake.pty.resize).toHaveBeenCalledWith(120, 40);
    service.resize(id, 0, 0);
    expect(fake.pty.resize).toHaveBeenCalledTimes(1);
    fake.exit(0);
    expect(deps.onExit).toHaveBeenCalledWith({ id, exitCode: 0 });
  });

  it('does not report an exit for a terminal it killed itself', () => {
    const { service, deps, fake } = setup();
    const { id } = service.create({ cwd: '/p', cols: 80, rows: 24 });
    service.kill(id);
    expect(fake.pty.kill).toHaveBeenCalled();
    fake.exit(1);
    expect(deps.onExit).not.toHaveBeenCalled();
  });

  it('reports a running process when any shell has a child', async () => {
    const hasChildren = vi.fn(async () => true);
    const { service } = setup({ hasChildren });
    expect(await service.hasRunningProcess()).toBe(false);
    service.create({ cwd: '/p', cols: 80, rows: 24 });
    expect(await service.hasRunningProcess()).toBe(true);
  });

  it('checks a single terminal by id', async () => {
    const hasChildren = vi.fn(async () => true);
    const { service } = setup({ hasChildren });
    const { id } = service.create({ cwd: '/p', cols: 80, rows: 24 });
    expect(await service.hasRunningProcess(id)).toBe(true);
    expect(await service.hasRunningProcess('missing')).toBe(false);
  });
});
