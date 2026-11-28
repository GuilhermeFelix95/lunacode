import { describe, expect, it, vi } from 'vitest';
import { createCodexAdapter } from './codex.adapter';

const result = (exitCode: number | null, stdout = '') => ({ exitCode, stdout, timedOut: false });

describe('CodexAdapter.detect', () => {
  it('reports not-installed when codex is not on PATH', async () => {
    const runCommand = vi.fn();
    const adapter = createCodexAdapter({ findExecutable: () => undefined, runCommand });

    expect(await adapter.detect()).toEqual({ status: 'not-installed' });
    expect(runCommand).not.toHaveBeenCalled();
  });

  it('gets the executable version from the PATH executable and reads the login from its exit code', async () => {
    const runCommand = vi.fn((_file: string, args: readonly string[]) =>
      Promise.resolve(args[0] === '--version' ? result(0, 'codex-cli 0.42.0') : result(0)),
    );
    const adapter = createCodexAdapter({
      findExecutable: () => 'C:\\Users\\me\\bin\\codex.exe',
      runCommand,
    });

    expect(await adapter.detect()).toEqual({
      status: 'installed',
      executablePath: 'C:\\Users\\me\\bin\\codex.exe',
      version: '0.42.0',
      auth: 'logged-in',
    });
    expect(runCommand).toHaveBeenCalledWith('C:\\Users\\me\\bin\\codex.exe', ['--version']);
    expect(runCommand).toHaveBeenCalledWith('C:\\Users\\me\\bin\\codex.exe', ['login', 'status']);
  });

  it('returns a null version when the version output has no semantic version', async () => {
    const adapter = createCodexAdapter({
      findExecutable: () => 'C:\\bin\\codex.exe',
      runCommand: async () => result(0, 'Codex CLI'),
    });

    expect(await adapter.detect()).toEqual({
      status: 'installed',
      executablePath: 'C:\\bin\\codex.exe',
      version: null,
      auth: 'logged-in',
    });
  });

  it.each([
    [1, 'logged-out'],
    [2, 'unknown'],
    [null, 'unknown'],
  ] as const)('maps login status exit code %s to %s', async (exitCode, auth) => {
    const adapter = createCodexAdapter({
      findExecutable: () => 'C:\\bin\\codex.exe',
      runCommand: async (_file, args) =>
        args[0] === '--version' ? result(0, 'codex-cli 0.42.0') : result(exitCode),
    });

    expect(await adapter.detect()).toMatchObject({ auth });
  });
});
