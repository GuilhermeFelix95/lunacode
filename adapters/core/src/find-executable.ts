import { statSync } from 'node:fs';
import { posix, win32 } from 'node:path';

export interface FindExecutableOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  /** Injectable for tests. */
  isFile?: (path: string) => boolean;
}

const defaultIsFile = (path: string): boolean => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

/** Resolves the first match for any of `names` on PATH (honours PATHEXT on Windows). */
export function findExecutable(
  names: readonly string[],
  {
    env = process.env,
    platform = process.platform,
    isFile = defaultIsFile,
  }: FindExecutableOptions = {},
): string | undefined {
  const isWindows = platform === 'win32';
  const pathValue = env['PATH'] ?? env['Path'] ?? '';
  const { join, delimiter } = isWindows ? win32 : posix;
  const dirs = pathValue.split(delimiter).filter(Boolean);
  const exts = isWindows
    ? (env['PATHEXT'] ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
    : [''];

  for (const dir of dirs) {
    for (const name of names) {
      for (const ext of exts) {
        const candidate = join(dir, isWindows ? name + ext.toLowerCase() : name);
        if (isFile(candidate)) return candidate;
      }
    }
  }
  return undefined;
}
