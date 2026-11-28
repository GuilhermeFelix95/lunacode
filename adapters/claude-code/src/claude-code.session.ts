import type {
  PermissionMode,
  PermissionResult,
  PermissionUpdate,
  Query,
  SDKUserMessage,
  query,
} from '@anthropic-ai/claude-agent-sdk';
import { AsyncQueue } from '@luna/adapter-core';
import type {
  CliSession,
  ModelInfo,
  PermissionDecision,
  SessionEvent,
  StartSessionOptions,
} from '@luna/shared';
import { mapSdkMessage } from './map-sdk-message';
import { isClaudeEffort } from './effort-levels';
import { isClaudePermissionMode } from './permission-modes';

export type ClaudeQueryFn = (params: Parameters<typeof query>[0]) => Query;

interface PendingPermission {
  input: Record<string, unknown>;
  suggestions: PermissionUpdate[] | undefined;
  resolve(result: PermissionResult): void;
}

function toMode(id: string | undefined): PermissionMode | undefined {
  if (id === undefined) return undefined;
  if (!isClaudePermissionMode(id)) throw new Error(`Unknown permission mode: ${id}`);
  return id;
}

export class ClaudeCodeSession implements CliSession {
  private readonly out = new AsyncQueue<SessionEvent>();
  private readonly input = new AsyncQueue<SDKUserMessage>();
  private readonly pending = new Map<string, PendingPermission>();
  private readonly abort = new AbortController();
  private readonly claude: Query;
  private requestCount = 0;

  constructor(queryFn: ClaudeQueryFn, executablePath: string, options: StartSessionOptions) {
    const permissionMode = toMode(options.permissionMode);
    this.claude = queryFn({
      prompt: this.input,
      options: {
        cwd: options.cwd,
        pathToClaudeCodeExecutable: executablePath,
        includePartialMessages: true,
        abortController: this.abort,
        ...(permissionMode && { permissionMode }),
        ...(permissionMode === 'bypassPermissions' && { allowDangerouslySkipPermissions: true }),
        ...(options.resumeSessionId && { resume: options.resumeSessionId }),
        canUseTool: (toolName, toolInput, details) =>
          this.requestPermission(toolName, toolInput, details),
      },
    });
    void this.pump();
  }

  events(): AsyncIterable<SessionEvent> {
    return this.out;
  }

  send(text: string): void {
    this.input.push({
      type: 'user',
      message: { role: 'user', content: text },
      parent_tool_use_id: null,
    });
  }

  respondToPermission(requestId: string, decision: PermissionDecision): void {
    const pending = this.pending.get(requestId);
    if (!pending) return;
    this.pending.delete(requestId);
    pending.resolve(
      decision.behavior === 'allow'
        ? {
            behavior: 'allow',
            updatedInput: pending.input,
            ...(decision.alwaysAllow &&
              pending.suggestions && { updatedPermissions: pending.suggestions }),
          }
        : { behavior: 'deny', message: decision.message ?? 'Denied by the user.' },
    );
  }

  async interrupt(): Promise<void> {
    await this.claude.interrupt();
  }

  async setPermissionMode(modeId: string): Promise<void> {
    const mode = toMode(modeId);
    if (mode) await this.claude.setPermissionMode(mode);
  }

  async setEffort(effortId: string): Promise<void> {
    if (!isClaudeEffort(effortId)) throw new Error(`Unknown effort level: ${effortId}`);
    await this.claude.applyFlagSettings({ effortLevel: effortId });
  }

  async listModels(): Promise<ModelInfo[]> {
    const models = await this.claude.supportedModels();
    return models.map((m) => ({ id: m.value, label: m.displayName, description: m.description }));
  }

  async setModel(modelId: string): Promise<void> {
    await this.claude.setModel(modelId);
  }

  close(): void {
    this.input.close();
    this.abort.abort();
    this.claude.close();
    this.denyAllPending('Session closed.');
  }

  private requestPermission(
    toolName: string,
    toolInput: Record<string, unknown>,
    details: {
      signal: AbortSignal;
      suggestions?: PermissionUpdate[];
      title?: string;
      toolUseID?: string;
    },
  ): Promise<PermissionResult> {
    const id = `permission-${++this.requestCount}`;
    return new Promise((resolve) => {
      this.pending.set(id, { input: toolInput, suggestions: details.suggestions, resolve });
      details.signal.addEventListener('abort', () => {
        if (this.pending.delete(id)) resolve({ behavior: 'deny', message: 'Cancelled.' });
      });
      this.out.push({
        type: 'permission_request',
        request: {
          id,
          toolName,
          input: toolInput,
          ...(details.toolUseID && { toolCallId: details.toolUseID }),
          ...(details.title && { title: details.title }),
          canAlwaysAllow: Boolean(details.suggestions?.length),
        },
      });
    });
  }

  private denyAllPending(message: string): void {
    for (const pending of this.pending.values()) pending.resolve({ behavior: 'deny', message });
    this.pending.clear();
  }

  private async pump(): Promise<void> {
    try {
      for await (const message of this.claude) {
        for (const event of mapSdkMessage(message)) this.out.push(event);
      }
    } catch (error) {
      if (!this.abort.signal.aborted) {
        this.out.push({
          type: 'error',
          message: error instanceof Error ? error.message : 'Claude Code session failed.',
        });
      }
    } finally {
      this.denyAllPending('Session ended.');
      this.out.close();
    }
  }
}
