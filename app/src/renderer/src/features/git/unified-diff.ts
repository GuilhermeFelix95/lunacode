import type { Hunk } from '../session/diff';

/** Turns the output of `git diff` into hunks; the file headers are dropped. */
export function parseUnifiedDiff(patch: string): Hunk[] {
  const hunks: Hunk[] = [];
  let current: Hunk | null = null;
  for (const line of patch.split('\n')) {
    if (line.startsWith('@@')) {
      current = { lines: [] };
      hunks.push(current);
    } else if (!current || line.startsWith('\\')) {
      continue;
    } else if (line.startsWith('+')) {
      current.lines.push({ type: 'add', text: line.slice(1) });
    } else if (line.startsWith('-')) {
      current.lines.push({ type: 'del', text: line.slice(1) });
    } else if (line.startsWith(' ')) {
      current.lines.push({ type: 'ctx', text: line.slice(1) });
    }
  }
  return hunks;
}

export const DIFF_PREFIX = 'diff:';
export const isDiffTab = (path: string): boolean => path.startsWith(DIFF_PREFIX);
export const diffTabPath = (path: string): string => DIFF_PREFIX + path;
export const diffTarget = (tab: string): string => tab.slice(DIFF_PREFIX.length);
