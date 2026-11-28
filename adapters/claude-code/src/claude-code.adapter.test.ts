import { describe, expect, it, vi } from 'vitest';
import { createClaudeCodeAdapter } from './claude-code.adapter';

const result = (exitCode: number | null, stdout = '') => ({ exitCode, stdout, timedOut: false });

describe('ClaudeCodeAdapter.detect', () => {
  it('reports not-installed when claude is not on PATH', async () => {
    const adapter = createClaudeCodeAdapter({ findExecutable: () => undefined });
    expect(await adapter.detect()).toEqual({ status: 'not-installed' });
  });

  it.each([
    [0, 'logged-in'],
    [1, 'logged-out'],
    [null, 'unknown'],
  ] as const)('maps auth exit code %s to %s', async (code, auth) => {
    const runCommand = vi.fn((_file: string, args: readonly string[]) =>
      Promise.resolve(args[0] === '--version' ? result(0, '2.1.211 (Claude Code)') : result(code)),
    );
    const adapter = createClaudeCodeAdapter({
      findExecutable: () => 'C:\\bin\\claude.exe',
      runCommand,
    });
    expect(await adapter.detect()).toEqual({
      status: 'installed',
      executablePath: 'C:\\bin\\claude.exe',
      version: '2.1.211',
      auth,
    });
  });

  it('rejects startSession when the CLI is missing', async () => {
    const adapter = createClaudeCodeAdapter({ findExecutable: () => undefined });
    await expect(adapter.startSession({ cwd: '.' })).rejects.toThrow(/not found/);
  });
});
