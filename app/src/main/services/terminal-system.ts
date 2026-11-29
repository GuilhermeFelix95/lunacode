import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import * as pty from 'node-pty';
import { detectShells, type PtyProcess, type PtySpawnOptions } from './terminal.service';

/** Starts a shell attached to a pseudo-terminal (ConPTY on Windows). */
export function spawnPty(command: string, args: string[], options: PtySpawnOptions): PtyProcess {
  return pty.spawn(command, args, { name: 'xterm-256color', ...options });
}

/** Shells available on the user's PATH right now. */
export function shellsOnPath() {
  const pathValue = process.env['PATH'] ?? process.env['Path'] ?? '';
  return detectShells(process.platform, pathValue, existsSync);
}

/** True when the shell with this pid has a child process, such as a build or a server. */
export function hasChildProcess(pid: number): Promise<boolean> {
  const [command, args] =
    process.platform === 'win32'
      ? [
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            `@(Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid}" | Where-Object { $_.Name -ne 'conhost.exe' -and $_.Name -ne 'OpenConsole.exe' }).Count`,
          ],
        ]
      : ['pgrep', ['-P', String(pid)]];
  return new Promise((resolve) => {
    execFile(command, args, { timeout: 5000, windowsHide: true }, (error, stdout) => {
      if (process.platform === 'win32') resolve(!error && Number(stdout.trim()) > 0);
      else resolve(!error && stdout.trim().length > 0);
    });
  });
}
