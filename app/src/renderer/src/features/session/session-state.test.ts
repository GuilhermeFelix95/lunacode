import { describe, expect, it } from 'vitest';
import { deriveSessionStatus, projectName, sessionTitle, toolTarget } from './session-state';

const base = { permissions: [], busy: false, items: [] };
const request = { id: 'p', toolName: 'Bash', input: {}, canAlwaysAllow: false };

describe('deriveSessionStatus', () => {
  it('is idle when nothing is happening', () => {
    expect(deriveSessionStatus(base)).toBe('idle');
  });
  it('needs-you wins over working', () => {
    expect(deriveSessionStatus({ ...base, busy: true, permissions: [request] })).toBe('needs-you');
  });
  it('is working while busy', () => {
    expect(deriveSessionStatus({ ...base, busy: true })).toBe('working');
  });
  it('is failed when the last item is an error and not busy', () => {
    const items = [{ kind: 'error' as const, id: 'e', message: 'x' }];
    expect(deriveSessionStatus({ ...base, items })).toBe('failed');
    expect(deriveSessionStatus({ ...base, items, busy: true })).toBe('working');
  });
});

describe('projectName', () => {
  it('uses the last folder of Windows and POSIX paths', () => {
    expect(projectName('C:\\Users\\a\\luna-app')).toBe('luna-app');
    expect(projectName('/home/a/api/')).toBe('api');
  });
});

describe('sessionTitle', () => {
  it('is empty without a user message and shortens long ones', () => {
    expect(sessionTitle([])).toBe('');
    const long = { kind: 'user' as const, id: 'u', text: 'a'.repeat(60) };
    expect(sessionTitle([long])).toHaveLength(40);
    expect(sessionTitle([long]).endsWith('…')).toBe(true);
  });
});

describe('toolTarget', () => {
  it('picks the first known key', () => {
    expect(toolTarget({ file_path: 'a.ts', command: 'x' })).toBe('a.ts');
    expect(toolTarget({ foo: 1 })).toBe('');
  });
});
