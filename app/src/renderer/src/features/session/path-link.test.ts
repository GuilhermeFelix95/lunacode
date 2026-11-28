import { describe, expect, it } from 'vitest';
import { toProjectPath } from './path-link';

const cwd = 'C:\\Users\\me\\proj';

describe('toProjectPath', () => {
  it('makes an absolute path inside the project relative', () => {
    expect(toProjectPath(cwd, 'C:\\Users\\me\\proj\\src\\app.ts')).toBe('src/app.ts');
    expect(toProjectPath(cwd, 'c:/users/me/proj/a.html')).toBe('a.html');
  });

  it('keeps relative paths and drops the line suffix', () => {
    expect(toProjectPath(cwd, './src/app.ts:12:3')).toBe('src/app.ts');
    expect(toProjectPath(cwd, 'README.md')).toBe('README.md');
  });

  it('accepts folders written with a slash', () => {
    expect(toProjectPath(cwd, 'src/')).toBe('src');
    expect(toProjectPath(cwd, 'src/components')).toBe('src/components');
    expect(toProjectPath(cwd, 'C:\\Users\\me\\proj\\src\\')).toBe('src');
  });

  it('rejects paths outside the project, urls, globs and plain words', () => {
    expect(toProjectPath(cwd, 'C:\\Users\\me\\other\\a.ts')).toBeNull();
    expect(toProjectPath(cwd, '../a.ts')).toBeNull();
    expect(toProjectPath(cwd, 'https://x.dev/a.html')).toBeNull();
    expect(toProjectPath(cwd, 'src/*.ts')).toBeNull();
    expect(toProjectPath(cwd, 'useState')).toBeNull();
    expect(toProjectPath(cwd, 'src')).toBeNull();
  });
});
