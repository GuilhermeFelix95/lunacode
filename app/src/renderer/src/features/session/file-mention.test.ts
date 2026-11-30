import { describe, expect, it } from 'vitest';
import { insertFileMention, mentionQuery } from './file-mention';

describe('file mention', () => {
  it('detects @query at start or after whitespace', () => {
    expect(mentionQuery('@src/ap', 7)).toEqual({ query: 'src/ap', start: 0, end: 7 });
    expect(mentionQuery('check @App.ts', 13)).toEqual({ query: 'App.ts', start: 6, end: 13 });
    expect(mentionQuery('email@domain.com', 16)).toBeNull();
  });

  it('replaces @query with the chosen path', () => {
    expect(insertFileMention('read @src/ma please', 12, 'src/main/index.ts')).toBe(
      'read @src/main/index.ts please',
    );
    expect(insertFileMention('@app', 4, 'app/package.json')).toBe('@app/package.json ');
  });
});
