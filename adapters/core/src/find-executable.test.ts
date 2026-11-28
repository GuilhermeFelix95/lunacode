import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findExecutable } from './find-executable';

describe('findExecutable', () => {
  it('honours PATH order and PATHEXT on Windows', () => {
    const files = new Set(['C:\\b\\claude.exe']);
    const found = findExecutable(['claude'], {
      platform: 'win32',
      env: { PATH: 'C:\\a;C:\\b', PATHEXT: '.CMD;.EXE' },
      isFile: (p) => files.has(p),
    });
    expect(found).toBe('C:\\b\\claude.exe');
  });

  it('finds the bare name on POSIX', () => {
    const found = findExecutable(['claude'], {
      platform: 'linux',
      env: { PATH: ['/usr/bin', '/opt/bin'].join(delimiter) },
      isFile: (p) => p === join('/opt/bin', 'claude'),
    });
    expect(found).toBe(join('/opt/bin', 'claude'));
  });

  it('returns undefined when nothing matches', () => {
    expect(
      findExecutable(['claude'], {
        platform: 'linux',
        env: { PATH: '/usr/bin' },
        isFile: () => false,
      }),
    ).toBeUndefined();
  });
});
