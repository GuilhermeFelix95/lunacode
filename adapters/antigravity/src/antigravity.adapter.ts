import { findExecutable, runCommand, type RunCommand } from '@luna/adapter-core';
import type { AuthState, CliAdapter, CliDetection } from '@luna/shared';
import { probeAuth } from './antigravity.auth';
import {
  ANTIGRAVITY_EFFORT_LEVELS,
  ANTIGRAVITY_MODES,
  AntigravitySession,
} from './antigravity.session';

const EXECUTABLE_NAMES = ['agy'] as const;

export interface AntigravityAdapterDeps {
  findExecutable?: (names: readonly string[]) => string | undefined;
  runCommand?: RunCommand;
  probeAuth?: (executablePath: string) => Promise<AuthState>;
}

export function createAntigravityAdapter(deps: AntigravityAdapterDeps = {}): CliAdapter {
  const find = deps.findExecutable ?? ((names) => findExecutable(names));
  const run = deps.runCommand ?? runCommand;
  const auth = deps.probeAuth ?? probeAuth;

  return {
    id: 'antigravity',
    displayName: 'Antigravity',
    capabilities: {
      resumeSession: true,
      interrupt: true,
      switchPermissionMode: true,
      alwaysAllow: true,
      switchEffort: true,
      switchModel: true,
    },
    permissionModes: ANTIGRAVITY_MODES,
    effortLevels: ANTIGRAVITY_EFFORT_LEVELS,

    async detect(): Promise<CliDetection> {
      const executablePath = find(EXECUTABLE_NAMES);
      if (!executablePath) return { status: 'not-installed' };
      const { stdout } = await run(executablePath, ['--version']);
      const version = /\d+\.\d+\.\d+/.exec(stdout)?.[0] ?? null;
      return {
        status: 'installed',
        executablePath,
        version,
        auth: await auth(executablePath).catch((): AuthState => 'unknown'),
      };
    },

    startSession(options) {
      const executablePath = find(EXECUTABLE_NAMES);
      if (!executablePath) return Promise.reject(new Error('Antigravity was not found on PATH.'));
      try {
        return Promise.resolve(new AntigravitySession(executablePath, options));
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
    },
  };
}
