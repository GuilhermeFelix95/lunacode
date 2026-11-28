import { describe, expect, it } from 'vitest';
import type { GitChange } from '@luna/shared';
import { changesDiffer, newFileCount } from './changes-diff';

const c = (path: string, added = 1, removed = 0, status: GitChange['status'] = 'M'): GitChange => ({
  path,
  status,
  added,
  removed,
});

describe('changesDiffer', () => {
  it('is false for the same list, in any order', () => {
    expect(changesDiffer([c('a'), c('b')], [c('b'), c('a')])).toBe(false);
  });

  it('is true when a file appears, disappears or its counts change', () => {
    expect(changesDiffer([c('a')], [c('a'), c('b')])).toBe(true);
    expect(changesDiffer([c('a'), c('b')], [c('a')])).toBe(true);
    expect(changesDiffer([c('a', 1)], [c('a', 2)])).toBe(true);
    expect(changesDiffer([c('a', 1, 0, 'M')], [c('a', 1, 0, 'D')])).toBe(true);
  });
});

describe('newFileCount', () => {
  it('counts only files that were not listed before', () => {
    expect(newFileCount([c('a')], [c('a', 5), c('b'), c('c')])).toBe(2);
    expect(newFileCount([c('a'), c('b')], [c('a')])).toBe(0);
  });
});
