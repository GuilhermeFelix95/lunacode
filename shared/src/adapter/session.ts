import type { SessionEvent } from './events';
import type { PermissionDecision } from './permissions';

export interface StartSessionOptions {
  cwd: string;
  /** One of the ids from `CliAdapter.permissionModes`. */
  permissionMode?: string;
  /** CLI-native session id to continue, when `capabilities.resumeSession` is true. */
  resumeSessionId?: string;
}

/** One running conversation with a CLI (one CLI process per session). */
export interface CliSession {
  /** Single-consumer stream; ends when the session is closed. */
  events(): AsyncIterable<SessionEvent>;
  send(text: string): void;
  respondToPermission(requestId: string, decision: PermissionDecision): void;
  /** Stops the current turn, keeping the session open. */
  interrupt(): Promise<void>;
  setPermissionMode(modeId: string): Promise<void>;
  /** One of the ids from `CliAdapter.effortLevels`; applies from the next turn. */
  setEffort(effortId: string): Promise<void>;
  close(): void;
}
