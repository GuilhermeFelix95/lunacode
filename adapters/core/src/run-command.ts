import { execFile } from 'node:child_process';

export interface CommandResult {
  exitCode: number | null;
  stdout: string;
  timedOut: boolean;
}

export type RunCommand = (
  file: string,
  args: readonly string[],
  timeoutMs?: number,
) => Promise<CommandResult>;

/** Runs a short probe command (e.g. `--version`). Output is returned, never logged. */
export const runCommand: RunCommand = (file, args, timeoutMs = 5000) =>
  new Promise((resolve) => {
    const isBatch = process.platform === 'win32' && /\.(cmd|bat)$/i.test(file);
    execFile(
      isBatch ? (process.env['ComSpec'] ?? 'cmd.exe') : file,
      isBatch ? ['/d', '/c', file, ...args] : [...args],
      { timeout: timeoutMs, windowsHide: true },
      (error, stdout) => {
        const err = error as (NodeJS.ErrnoException & { killed?: boolean }) | null;
        resolve({
          exitCode: err ? (typeof err.code === 'number' ? err.code : null) : 0,
          stdout: String(stdout),
          timedOut: Boolean(err?.killed),
        });
      },
    );
  });
