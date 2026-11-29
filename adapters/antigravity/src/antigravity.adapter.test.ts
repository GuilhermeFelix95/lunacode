import { describe, expect, it, vi } from 'vitest';
import { createAntigravityAdapter } from './antigravity.adapter';
import { classifySessionNew } from './antigravity.auth';

const result = (exitCode: number | null, stdout = '') => ({ exitCode, stdout, timedOut: false });

describe('AntigravityAdapter.detect', () => {
  it('reports not-installed when agy is not on PATH', async () => {
    const runCommand = vi.fn();
    const probeAuth = vi.fn();
    const adapter = createAntigravityAdapter({
      findExecutable: () => undefined,
      runCommand,
      probeAuth,
    });

    expect(await adapter.detect()).toEqual({ status: 'not-installed' });
    expect(runCommand).not.toHaveBeenCalled();
    expect(probeAuth).not.toHaveBeenCalled();
  });

  it('reads the version and takes the login state from the ACP probe', async () => {
    const probeAuth = vi.fn(() => Promise.resolve('logged-out' as const));
    const adapter = createAntigravityAdapter({
      findExecutable: () => 'C:\\bin\\agy.exe',
      runCommand: async () => result(0, 'agy 1.5.19'),
      probeAuth,
    });

    expect(await adapter.detect()).toEqual({
      status: 'installed',
      executablePath: 'C:\\bin\\agy.exe',
      version: '1.5.19',
      auth: 'logged-out',
    });
    expect(probeAuth).toHaveBeenCalledWith('C:\\bin\\agy.exe');
  });

  it('falls back to unknown login when the probe fails', async () => {
    const adapter = createAntigravityAdapter({
      findExecutable: () => 'agy',
      runCommand: async () => result(0, 'no version here'),
      probeAuth: () => Promise.reject(new Error('boom')),
    });

    expect(await adapter.detect()).toMatchObject({ version: null, auth: 'unknown' });
  });

  it('mirrors the permission modes of agy including Allow all', () => {
    const adapter = createAntigravityAdapter();
    expect(adapter.permissionModes.map((mode) => mode.id)).toEqual([
      'default',
      'accept-edits',
      'auto',
      'plan',
      'bypass',
    ]);
    expect(adapter.effortLevels.map((level) => level.id)).toEqual([
      'low',
      'medium',
      'high',
      'xhigh',
    ]);
  });
});

describe('classifySessionNew', () => {
  it('maps the reply to a login state', () => {
    expect(classifySessionNew({ result: { sessionId: 's' } })).toBe('logged-in');
    expect(classifySessionNew({ error: { code: -32000 } })).toBe('logged-out');
    expect(classifySessionNew({ error: { code: -32603 } })).toBe('unknown');
  });
});
