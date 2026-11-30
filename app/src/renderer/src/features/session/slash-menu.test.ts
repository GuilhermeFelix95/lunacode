import { describe, expect, it } from 'vitest';
import type { CommandInfo } from '@luna/shared';
import { filterCommands, insertSlashCommand, slashQuery } from './slash-menu';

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

  it('opens on the leading command at the cursor and preserves the rest of the draft', () => {
    expect(slashQuery('  /rev review this', 6)).toBe('rev');
    expect(insertSlashCommand('  /rev review this', 6, '/review ')).toBe('  /review review this');
    expect(insertSlashCommand('/brotestar depois', 4, '/luna-app-browser ')).toBe(
      '/luna-app-browser testar depois',
    );
    expect(slashQuery('text /rev', 9)).toBeNull();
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

describe('Luna commands stay on top', () => {
  it('lists Luna commands before the CLI ones, even when those match better', () => {
    const make = (name: string, origin: 'cli' | 'luna') =>
      ({ name, insert: `/${name}`, description: '', origin }) as CommandInfo;
    const out = filterCommands(
      [make('visual-notes', 'cli'), make('luna-app-visuals', 'luna')],
      'visual',
    );
    expect(out.map((c) => c.name)).toEqual(['luna-app-visuals', 'visual-notes']);
  });
});
