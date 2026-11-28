import { describe, expect, it } from 'vitest';
import { diffTabPath, diffTarget, isDiffTab, parseUnifiedDiff } from './unified-diff';

const PATCH = [
  'diff --git a/a.ts b/a.ts',
  'index 1..2 100644',
  '--- a/a.ts',
  '+++ b/a.ts',
  '@@ -1,2 +1,2 @@',
  ' keep',
  '-old',
  '+new',
  '\\ No newline at end of file',
  '@@ -9 +9 @@',
  '+tail',
].join('\n');

describe('parseUnifiedDiff', () => {
  it('splits hunks and drops headers and markers', () => {
    const hunks = parseUnifiedDiff(PATCH);
    expect(hunks).toHaveLength(2);
    expect(hunks[0].lines).toEqual([
      { type: 'ctx', text: 'keep' },
      { type: 'del', text: 'old' },
      { type: 'add', text: 'new' },
    ]);
    expect(hunks[1].lines).toEqual([{ type: 'add', text: 'tail' }]);
  });

  it('returns nothing for text without hunks', () => {
    expect(parseUnifiedDiff('')).toEqual([]);
  });
});

describe('diff tab paths', () => {
  it('round-trips and never matches a plain file', () => {
    expect(isDiffTab(diffTabPath('src/a.ts'))).toBe(true);
    expect(isDiffTab('src/a.ts')).toBe(false);
    expect(diffTarget(diffTabPath('src/a.ts'))).toBe('src/a.ts');
  });
});
