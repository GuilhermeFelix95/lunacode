import type { GitChange } from '@luna/shared';

const key = (c: GitChange): string => `${c.path}|${c.status}|${c.added}|${c.removed}`;

/** True when the two lists differ in any file, status or line count. */
export function changesDiffer(prev: readonly GitChange[], next: readonly GitChange[]): boolean {
  if (prev.length !== next.length) return true;
  const before = new Set(prev.map(key));
  return next.some((c) => !before.has(key(c)));
}

/** How many files in `next` were not in `prev` at all. */
export function newFileCount(prev: readonly GitChange[], next: readonly GitChange[]): number {
  const before = new Set(prev.map((c) => c.path));
  return next.filter((c) => !before.has(c.path)).length;
}
