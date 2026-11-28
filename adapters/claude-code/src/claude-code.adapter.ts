import { getSessionMessages, query } from '@anthropic-ai/claude-agent-sdk';
import { findExecutable, runCommand, type RunCommand } from '@luna/adapter-core';
import type { AuthState, CliAdapter, CliDetection } from '@luna/shared';
import {
  ClaudeCodeSession,
  type ClaudeGetSessionMessagesFn,
  type ClaudeQueryFn,
} from './claude-code.session';
import { CLAUDE_EFFORT_LEVELS } from './effort-levels';
import { CLAUDE_PERMISSION_MODES } from './permission-modes';

const EXECUTABLE_NAMES = ['claude'] as const;

export interface ClaudeCodeAdapterDeps {
  query?: ClaudeQueryFn;
  getSessionMessages?: ClaudeGetSessionMessagesFn;
  findExecutable?: (names: readonly string[]) => string | undefined;
  runCommand?: RunCommand;
}

export function createClaudeCodeAdapter(deps: ClaudeCodeAdapterDeps = {}): CliAdapter {
  const queryFn = deps.query ?? query;
  const getMessages = deps.getSessionMessages ?? getSessionMessages;
  const find = deps.findExecutable ?? ((names) => findExecutable(names));
  const run = deps.runCommand ?? runCommand;

  async function authState(executablePath: string): Promise<AuthState> {
    // Exit code only: `claude auth status` output is never read.
    const { exitCode } = await run(executablePath, ['auth', 'status']);
    if (exitCode === 0) return 'logged-in';
    return exitCode === 1 ? 'logged-out' : 'unknown';
  }

  return {
    id: 'claude-code',
    displayName: 'Claude Code',
    capabilities: {
      resumeSession: true,
      interrupt: true,
      switchPermissionMode: true,
      switchEffort: true,
      switchModel: true,
      alwaysAllow: true,
    },
    permissionModes: CLAUDE_PERMISSION_MODES,
    effortLevels: CLAUDE_EFFORT_LEVELS,

    async detect(): Promise<CliDetection> {
      const executablePath = find(EXECUTABLE_NAMES);
      if (!executablePath) return { status: 'not-installed' };
      const [versionResult, auth] = await Promise.all([
        run(executablePath, ['--version']),
        authState(executablePath),
      ]);
      const version = /\d+\.\d+\.\d+/.exec(versionResult.stdout)?.[0] ?? null;
      return { status: 'installed', executablePath, version, auth };
    },

    startSession(options) {
      const executablePath = find(EXECUTABLE_NAMES);
      if (!executablePath) return Promise.reject(new Error('Claude Code was not found on PATH.'));
      try {
        return Promise.resolve(
          new ClaudeCodeSession(queryFn, executablePath, options, getMessages),
        );
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
    },
  };
}
