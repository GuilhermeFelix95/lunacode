import { describe, expect, it } from 'vitest';
import { diffLines, fileChangesFromRequest, splitPath } from './diff';

describe('diffLines', () => {
  it('keeps unchanged lines as context and marks the rest', () => {
    const d = diffLines('a\nb\nc', 'a\nB\nc');
    expect(d.map((l) => l.type)).toEqual(['ctx', 'del', 'add', 'ctx']);
  });
  it('treats an empty side as no lines', () => {
    expect(diffLines('', 'x\ny').map((l) => l.type)).toEqual(['add', 'add']);
  });
});

describe('fileChangesFromRequest', () => {
  it('counts an Edit', () => {
    const [c] = fileChangesFromRequest('Edit', {
      file_path: 'src/a.ts',
      old_string: 'one\ntwo',
      new_string: 'one\n2\n3',
    })!;
    expect(c).toMatchObject({ path: 'src/a.ts', added: 2, removed: 1 });
  });
  it('turns a Write into additions only', () => {
    const [c] = fileChangesFromRequest('Write', { file_path: 'a.txt', content: 'x\ny\nz' })!;
    expect(c).toMatchObject({ added: 3, removed: 0 });
  });
  it('gives MultiEdit one hunk per edit', () => {
    const [c] = fileChangesFromRequest('MultiEdit', {
      file_path: 'a.ts',
      edits: [
        { old_string: 'a', new_string: 'b' },
        { old_string: 'c', new_string: 'd' },
      ],
    })!;
    expect(c.hunks).toHaveLength(2);
  });
  it('returns null for other tools or a missing path', () => {
    expect(fileChangesFromRequest('Bash', { command: 'ls' })).toBeNull();
    expect(fileChangesFromRequest('Edit', {})).toBeNull();
  });
});

describe('splitPath', () => {
  it('splits Windows and POSIX paths', () => {
    expect(splitPath('a\\b\\c.ts')).toEqual(['a\\b\\', 'c.ts']);
    expect(splitPath('a/b/c.ts')).toEqual(['a/b/', 'c.ts']);
    expect(splitPath('c.ts')).toEqual(['', 'c.ts']);
  });
});
