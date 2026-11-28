import { describe, expect, it } from 'vitest';
import {
  activeAfterClose,
  baseName,
  diskChange,
  isDirty,
  newFile,
  withRead,
} from './workspace.logic';

const ready = (content = 'a', saved = 'a') => ({
  ...withRead(newFile('a.ts'), { kind: 'text', content: saved, mtimeMs: 10, readOnly: false }),
  content,
});

describe('workspace logic', () => {
  it('knows when a file has unsaved changes', () => {
    expect(isDirty(ready())).toBe(false);
    expect(isDirty(ready('b'))).toBe(true);
    expect(isDirty(newFile('a.ts'))).toBe(false);
  });

  it('turns a binary or large result into a tab without text', () => {
    expect(withRead(newFile('x.png'), { kind: 'binary', size: 4 })).toMatchObject({
      status: 'binary',
      size: 4,
    });
  });

  it('reloads silently when nothing was edited and warns when something was', () => {
    expect(diskChange(ready(), { exists: true, mtimeMs: 11 })).toBe('reload');
    expect(diskChange(ready('b'), { exists: true, mtimeMs: 11 })).toBe('changed');
    expect(diskChange(ready(), { exists: true, mtimeMs: 10 })).toBe('none');
  });

  it('reports deleted files once', () => {
    const f = ready();
    expect(diskChange(f, { exists: false })).toBe('deleted');
    expect(diskChange({ ...f, disk: 'deleted' }, { exists: false })).toBe('none');
  });

  it('ignores changes while saving', () => {
    expect(diskChange({ ...ready(), saving: true }, { exists: true, mtimeMs: 99 })).toBe('none');
  });

  it('picks the neighbour after closing, then the conversation', () => {
    const tabs = [newFile('a'), newFile('b'), newFile('c')];
    expect(activeAfterClose(tabs, 'b')).toBe('c');
    expect(activeAfterClose(tabs, 'c')).toBe('b');
    expect(activeAfterClose([newFile('a')], 'a')).toBeNull();
  });

  it('gets the file name from either separator', () => {
    expect(baseName('src\\a\\b.ts')).toBe('b.ts');
    expect(baseName('src/a/b.ts')).toBe('b.ts');
  });
});
