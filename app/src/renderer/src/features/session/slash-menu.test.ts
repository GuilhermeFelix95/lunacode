import { describe, expect, it } from 'vitest';
import type { CommandInfo } from '@luna/shared';
import { filterCommands, slashQuery } from './slash-menu';

const cmd = (name: string): CommandInfo => ({
  name,
  insert: `/${name} `,
  description: '',
  origin: 'cli',
});

describe('slashQuery', () => {
  it('opens only while the draft is a single slash or dollar token', () => {
    expect(slashQuery('/')).toBe('');
    expect(slashQuery('/rev')).toBe('rev');
    expect(slashQuery('$cre')).toBe('cre');
    expect(slashQuery('/review now')).toBeNull();
    expect(slashQuery('hello /x')).toBeNull();
    expect(slashQuery('/a/b')).toBeNull();
    expect(slashQuery('')).toBeNull();
  });
});

describe('filterCommands', () => {
  it('lists prefix matches before partial matches', () => {
    const list = [cmd('code-review'), cmd('review'), cmd('init')];
    expect(filterCommands(list, 'rev').map((c) => c.name)).toEqual(['review', 'code-review']);
    expect(filterCommands(list, '').length).toBe(3);
    expect(filterCommands(list, 'zzz')).toEqual([]);
  });
});
