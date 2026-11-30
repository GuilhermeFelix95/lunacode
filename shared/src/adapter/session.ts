import type { CommandInfo } from './commands';
import type { UsageInfo } from './usage';
import type { SessionEvent } from './events';
import type { ModelInfo } from './models';
import type { PermissionDecision } from './permissions';

/** A local HTTP MCP server the CLI should connect to for this session. */
export interface McpServerConfig {
  name: string;
  url: string;
  headers: Record<string, string>;
}

/** An image supplied by the user, encoded without a data URL prefix. */
export interface ImageAttachment {
  mimeType: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
  data: string;
}

export interface StartSessionOptions {
  cwd: string;
  /** One of the ids from `CliAdapter.permissionModes`. */
  permissionMode?: string;
  /** CLI-native session id to continue, when `capabilities.resumeSession` is true. */
  resumeSessionId?: string;
  /** MCP servers to offer to the CLI for this session. */
  mcpServers?: McpServerConfig[];
}

/** One running conversation with a CLI (one CLI process per session). */
export interface CliSession {
  /** Single-consumer stream; ends when the session is closed. */
  events(): AsyncIterable<SessionEvent>;
  send(text: string, images?: ImageAttachment[]): void;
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
