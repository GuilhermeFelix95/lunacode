import type { CliDetection } from './detection';
import type { EffortInfo } from './effort';
import type { PermissionModeInfo } from './permissions';
import type { CliSession, StartSessionOptions } from './session';

/** What this CLI supports; the UI shows only what is declared here. */
export interface AdapterCapabilities {
  resumeSession: boolean;
  interrupt: boolean;
  switchPermissionMode: boolean;
  alwaysAllow: boolean;
  /** True when the effort level can be changed during a session. */
  switchEffort: boolean;
  /** True when the CLI lists its models and the model can be changed during a session. */
  switchModel: boolean;
}

export interface CliAdapter {
  readonly id: string;
  readonly displayName: string;
  readonly capabilities: AdapterCapabilities;
  readonly permissionModes: readonly PermissionModeInfo[];
  /** Effort levels the CLI offers; empty when it has none. */
  readonly effortLevels: readonly EffortInfo[];
  /** Looks the CLI up on PATH; never reads credentials. */
  detect(): Promise<CliDetection>;
  startSession(options: StartSessionOptions): Promise<CliSession>;
}
