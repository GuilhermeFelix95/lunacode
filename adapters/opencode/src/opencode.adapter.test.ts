import { describe, expect, it, vi } from 'vitest';
import { createOpenCodeAdapter } from './opencode.adapter';

const result = (exitCode: number | null, stdout = '') => ({ exitCode, stdout, timedOut: false });

describe('OpenCodeAdapter.detect', () => {
  it('reports not-installed when opencode is not on PATH', async () => {
    const runCommand = vi.fn();
    const adapter = createOpenCodeAdapter({ findExecutable: () => undefined, runCommand });

    expect(await adapter.detect()).toEqual({ status: 'not-installed' });
    expect(runCommand).not.toHaveBeenCalled();
  });

  it('reads the version and leaves the login state unknown', async () => {
    const adapter = createOpenCodeAdapter({
      findExecutable: () => 'C:\\bin\\opencode.cmd',
      runCommand: async () => result(0, '2.4.2'),
    });

    expect(await adapter.detect()).toEqual({
      status: 'installed',
      executablePath: 'C:\\bin\\opencode.cmd',
      version: '2.4.2',
      auth: 'unknown',
    });
  });

  it('mirrors the build and plan agents and offers no effort', () => {
    const adapter = createOpenCodeAdapter();
    expect(adapter.permissionModes.map((mode) => mode.id)).toEqual(['build', 'plan']);
    expect(adapter.permissionModes.some((mode) => mode.skipsApproval)).toBe(false);
    expect(adapter.effortLevels).toEqual([]);
    expect(adapter.capabilities.switchEffort).toBe(false);
  });
});
