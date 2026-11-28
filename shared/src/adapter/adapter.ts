import type { CliDetection } from './detection';
import type { PermissionModeInfo } from './permissions';
import type { CliSession, StartSessionOptions } from './session';

/** What this CLI supports; the UI shows only what is declared here. */
export interface AdapterCapabilities {
  resumeSession: boolean;
  interrupt: boolean;
  switchPermissionMode: boolean;
  alwaysAllow: boolean;
}

export interface CliAdapter {
  readonly id: string;
  readonly displayName: string;
  readonly capabilities: AdapterCapabilities;
  readonly permissionModes: readonly PermissionModeInfo[];
  /** Looks the CLI up on PATH; never reads credentials. */
  detect(): Promise<CliDetection>;
  startSession(options: StartSessionOptions): Promise<CliSession>;
}
