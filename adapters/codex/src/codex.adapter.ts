import { findExecutable, runCommand, type RunCommand } from '@luna/adapter-core';
import type { AuthState, CliAdapter, CliDetection } from '@luna/shared';
import { CODEX_EFFORT_LEVELS, CodexSession } from './codex.session';

const EXECUTABLE_NAMES = ['codex'] as const;

export interface CodexAdapterDeps {
  findExecutable?: (names: readonly string[]) => string | undefined;
  runCommand?: RunCommand;
}

export function createCodexAdapter(deps: CodexAdapterDeps = {}): CliAdapter {
  const find = deps.findExecutable ?? ((names) => findExecutable(names));
  const run = deps.runCommand ?? runCommand;

  async function authState(executablePath: string): Promise<AuthState> {
    // Exit code only: `codex login status` output is never read.
    const { exitCode } = await run(executablePath, ['login', 'status']);
    if (exitCode === 0) return 'logged-in';
    return exitCode === 1 ? 'logged-out' : 'unknown';
  }

  return {
    id: 'codex',
    displayName: 'Codex',
    capabilities: {
      resumeSession: true,
      interrupt: true,
      switchPermissionMode: true,
      alwaysAllow: false,
      switchEffort: true,
      switchModel: true,
    },
    permissionModes: [
      { id: 'untrusted', label: 'Untrusted', skipsApproval: false },
      { id: 'on-request', label: 'On request', skipsApproval: false },
      { id: 'never', label: 'Never ask', skipsApproval: true },
    ],

    effortLevels: CODEX_EFFORT_LEVELS,

    async detect(): Promise<CliDetection> {
      const executablePath = find(EXECUTABLE_NAMES);
      if (!executablePath) return { status: 'not-installed' };
      const { stdout } = await run(executablePath, ['--version']);
      const version = /\d+\.\d+\.\d+/.exec(stdout)?.[0] ?? null;
      return {
        status: 'installed',
        executablePath,
        version,
        auth: await authState(executablePath),
      };
    },

    startSession(options) {
      const executablePath = find(EXECUTABLE_NAMES);
      if (!executablePath) return Promise.reject(new Error('Codex was not found on PATH.'));
      try {
        return Promise.resolve(new CodexSession(executablePath, options));
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
    },
  };
}
