import { findExecutable, runCommand, type RunCommand } from '@luna/adapter-core';
import type { CliAdapter, CliDetection } from '@luna/shared';
import { OPENCODE_MODES, OpenCodeSession } from './opencode.session';

const EXECUTABLE_NAMES = ['opencode'] as const;

export interface OpenCodeAdapterDeps {
  findExecutable?: (names: readonly string[]) => string | undefined;
  runCommand?: RunCommand;
}

export function createOpenCodeAdapter(deps: OpenCodeAdapterDeps = {}): CliAdapter {
  const find = deps.findExecutable ?? ((names) => findExecutable(names));
  const run = deps.runCommand ?? runCommand;

  return {
    id: 'opencode',
    displayName: 'OpenCode',
    capabilities: {
      resumeSession: true,
      interrupt: true,
      switchPermissionMode: true,
      alwaysAllow: true,
      switchEffort: false,
      switchModel: true,
    },
    permissionModes: OPENCODE_MODES,
    effortLevels: [],

    async detect(): Promise<CliDetection> {
      const executablePath = find(EXECUTABLE_NAMES);
      if (!executablePath) return { status: 'not-installed' };
      const { stdout } = await run(executablePath, ['--version']);
      const version = /\d+\.\d+\.\d+/.exec(stdout)?.[0] ?? null;
      // OpenCode keeps several providers, so there is no single login to report.
      return { status: 'installed', executablePath, version, auth: 'unknown' };
    },

    startSession(options) {
      const executablePath = find(EXECUTABLE_NAMES);
      if (!executablePath) return Promise.reject(new Error('OpenCode was not found on PATH.'));
      try {
        return Promise.resolve(new OpenCodeSession(executablePath, options));
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
    },
  };
}
