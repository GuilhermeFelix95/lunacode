import { randomUUID } from 'node:crypto';
import { posix, win32 } from 'node:path';
import type {
  TerminalCreateRequest,
  TerminalCreateResult,
  TerminalDataEvent,
  TerminalExitEvent,
  TerminalShell,
} from '@luna/shared';

/** The slice of a node-pty process the service uses. */
export interface PtyProcess {
  readonly pid: number;
  onData(listener: (data: string) => void): void;
  onExit(listener: (e: { exitCode: number }) => void): void;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
}

export interface PtySpawnOptions {
  cwd: string;
  cols: number;
  rows: number;
  env: Record<string, string>;
}

export interface ShellDefinition extends TerminalShell {
  command: string;
  args: string[];
}

export interface TerminalDeps {
  spawn(command: string, args: string[], options: PtySpawnOptions): PtyProcess;
  /** Shells found on the user's PATH, in order of preference. */
  shells(): ShellDefinition[];
  /** True when the process has a child, meaning the user left something running. */
  hasChildren(pid: number): Promise<boolean>;
  onData(event: TerminalDataEvent): void;
  onExit(event: TerminalExitEvent): void;
  env: NodeJS.ProcessEnv;
}

const WINDOWS_SHELLS: ShellDefinition[] = [
  { id: 'powershell', name: 'PowerShell', command: 'powershell.exe', args: ['-NoLogo'] },
  { id: 'pwsh', name: 'PowerShell 7', command: 'pwsh.exe', args: ['-NoLogo'] },
  { id: 'cmd', name: 'Command Prompt', command: 'cmd.exe', args: [] },
  { id: 'bash', name: 'Git Bash', command: 'bash.exe', args: ['--login', '-i'] },
];

const POSIX_SHELLS: ShellDefinition[] = [
  { id: 'zsh', name: 'zsh', command: 'zsh', args: ['-l'] },
  { id: 'bash', name: 'bash', command: 'bash', args: ['-l'] },
  { id: 'pwsh', name: 'PowerShell 7', command: 'pwsh', args: ['-NoLogo'] },
  { id: 'sh', name: 'sh', command: 'sh', args: [] },
];

/**
 * Looks the known shells up on PATH. Luna never installs a shell and never reads
 * anything beyond whether the executable exists.
 */
export function detectShells(
  platform: NodeJS.Platform,
  pathValue: string,
  exists: (file: string) => boolean,
): ShellDefinition[] {
  const windows = platform === 'win32';
  const { delimiter, join } = windows ? win32 : posix;
  const dirs = pathValue.split(delimiter).filter(Boolean);
  const found: ShellDefinition[] = [];
  for (const shell of windows ? WINDOWS_SHELLS : POSIX_SHELLS) {
    const dir = dirs.find((d) => {
      // System32's bash.exe is the WSL launcher, not a shell for the project folder.
      if (windows && shell.id === 'bash' && /[\\/]system32$/i.test(d)) return false;
      return exists(join(d, shell.command));
    });
    if (dir) found.push({ ...shell, command: join(dir, shell.command) });
  }
  return found;
}

/** Owns the shell processes behind the terminal tabs. Free of Electron imports. */
export class TerminalService {
  private readonly terminals = new Map<string, PtyProcess>();

  constructor(private readonly deps: TerminalDeps) {}

  listShells(): TerminalShell[] {
    return this.deps.shells().map(({ id, name }) => ({ id, name }));
  }

  create(request: TerminalCreateRequest): TerminalCreateResult {
    const shells = this.deps.shells();
    const shell = shells.find((s) => s.id === request.shellId) ?? shells[0];
    if (!shell) throw new Error('No shell found on PATH');
    const id = randomUUID();
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(this.deps.env)) {
      if (value !== undefined) env[key] = value;
    }
    env['TERM'] = 'xterm-256color';
    env['COLORTERM'] = 'truecolor';
    const pty = this.deps.spawn(shell.command, shell.args, {
      cwd: request.cwd,
      cols: Math.max(2, request.cols),
      rows: Math.max(1, request.rows),
      env,
    });
    this.terminals.set(id, pty);
    pty.onData((data) => this.deps.onData({ id, data }));
    pty.onExit(({ exitCode }) => {
      if (this.terminals.delete(id)) this.deps.onExit({ id, exitCode });
    });
    return { id, shellName: shell.name };
  }

  write(id: string, data: string): void {
    this.terminals.get(id)?.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    if (cols < 2 || rows < 1) return;
    this.terminals.get(id)?.resize(cols, rows);
  }

  kill(id: string): void {
    const pty = this.terminals.get(id);
    if (!pty) return;
    this.terminals.delete(id);
    pty.kill();
  }

  /** Whether one terminal (or, without an id, any of them) runs a program besides its shell. */
  async hasRunningProcess(id?: string): Promise<boolean> {
    const ptys = id === undefined ? [...this.terminals.values()] : [this.terminals.get(id)];
    const checks = ptys.flatMap((pty) => (pty ? [this.deps.hasChildren(pty.pid)] : []));
    return (await Promise.all(checks)).some(Boolean);
  }

  killAll(): void {
    for (const id of [...this.terminals.keys()]) this.kill(id);
  }
}
