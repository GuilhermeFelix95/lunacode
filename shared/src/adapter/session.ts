import type { CommandInfo } from './commands';
import type { UsageInfo } from './usage';
import type { SessionEvent } from './events';
import type { ModelInfo } from './models';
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
  /** Models the CLI offers right now; empty when it does not list any. */
  listModels(): Promise<ModelInfo[]>;
  /** Commands and skills the CLI offers right now; empty when it does not list any. */
  listCommands(): Promise<CommandInfo[]>;
  /** Plan usage windows (5 hours, weekly); null when the CLI does not report them. */
  getUsage(): Promise<UsageInfo | null>;
  /** One of the ids from `listModels`; applies from the next turn. */
  setModel(modelId: string): Promise<void>;
  close(): void;
}
