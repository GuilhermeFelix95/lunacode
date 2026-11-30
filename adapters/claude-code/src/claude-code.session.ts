import { getSessionMessages } from '@anthropic-ai/claude-agent-sdk';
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
  ImageAttachment,
  CommandInfo,
  ModelInfo,
  PermissionDecision,
  SessionEvent,
  StartSessionOptions,
  UsageInfo,
  UsageWindow,
} from '@luna/shared';
import { mapSdkMessage } from './map-sdk-message';
import { isClaudeEffort } from './effort-levels';
import { isClaudePermissionMode } from './permission-modes';

export type ClaudeQueryFn = (params: Parameters<typeof query>[0]) => Query;
export type ClaudeGetSessionMessagesFn = typeof getSessionMessages;
type HistoryEntry = Extract<SessionEvent, { type: 'history' }>['messages'][number];
type HistoryToolEntry = Extract<HistoryEntry, { role: 'tool' }>;

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function textContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((rawBlock) => asRecord(rawBlock))
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text as string)
    .join('');
}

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

  constructor(
    queryFn: ClaudeQueryFn,
    executablePath: string,
    options: StartSessionOptions,
    getSessionMessagesFn: ClaudeGetSessionMessagesFn = getSessionMessages,
  ) {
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
        ...(options.mcpServers?.length && {
          mcpServers: Object.fromEntries(
            options.mcpServers.map((s) => [
              s.name,
              { type: 'http' as const, url: s.url, headers: s.headers },
            ]),
          ),
        }),
        hooks: {
          Stop: [
            {
              hooks: [
                async (input) => {
                  const level = 'effort' in input ? input.effort?.level : undefined;
                  if (level) this.out.push({ type: 'effort_applied', level });
                  return {};
                },
              ],
            },
          ],
        },
        canUseTool: (toolName, toolInput, details) =>
          this.requestPermission(toolName, toolInput, details),
      },
    });
    void this.pump(options, getSessionMessagesFn);
  }

  events(): AsyncIterable<SessionEvent> {
    return this.out;
  }

  send(text: string, images: ImageAttachment[] = []): void {
    this.input.push({
      type: 'user',
      message: {
        role: 'user',
        content: images.length
          ? [
              { type: 'text', text },
              ...images.map((image) => ({
                type: 'image' as const,
                source: { type: 'base64' as const, media_type: image.mimeType, data: image.data },
              })),
            ]
          : text,
      },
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
            updatedInput: decision.answers
              ? { ...pending.input, answers: decision.answers }
              : pending.input,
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

  async listCommands(): Promise<CommandInfo[]> {
    const commands = await this.claude.supportedCommands();
    return commands.map((c) => ({
      name: c.name,
      insert: `/${c.name} `,
      description: c.description,
      ...(c.argumentHint && { argumentHint: c.argumentHint }),
      origin: c.builtin ? 'cli' : c.name.includes(':') ? 'plugin' : 'skill',
    }));
  }

  async listModels(): Promise<ModelInfo[]> {
    const models = await this.claude.supportedModels();
    return models.map((m) => ({
      id: m.value,
      label: m.displayName,
      description: m.description,
      supportedEfforts: m.supportedEffortLevels ?? (m.supportsEffort ? undefined : []),
    }));
  }

  async getUsage(): Promise<UsageInfo | null> {
    const usage = await this.claude.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({
      skipBehaviors: true,
    });
    const limits = usage.rate_limits;
    if (!usage.rate_limits_available || !limits) return null;
    const windows: UsageWindow[] = [];
    for (const [id, w] of [
      ['five_hour', limits.five_hour],
      ['weekly', limits.seven_day],
    ] as const) {
      if (w?.utilization == null) continue;
      const at = w.resets_at ? Date.parse(w.resets_at) : NaN;
      windows.push({ id, usedPercent: w.utilization, resetsAt: Number.isNaN(at) ? null : at });
    }
    return { windows };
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

  private async pump(
    options: StartSessionOptions,
    getSessionMessagesFn: ClaudeGetSessionMessagesFn,
  ): Promise<void> {
    try {
      if (options.resumeSessionId) {
        await this.claude.initializationResult();
        let history = await getSessionMessagesFn(options.resumeSessionId, { dir: options.cwd });
        if (history.length === 0) history = await getSessionMessagesFn(options.resumeSessionId);
        const messages: HistoryEntry[] = [];
        const toolCalls = new Map<string, HistoryToolEntry>();
        for (const item of history) {
          if ((item.type !== 'user' && item.type !== 'assistant') || item.parent_tool_use_id)
            continue;
          const content = asRecord(item.message).content;
          if (item.type === 'assistant') {
            if (Array.isArray(content)) {
              for (const rawBlock of content) {
                const block = asRecord(rawBlock);
                if (block.type === 'text' && typeof block.text === 'string' && block.text) {
                  messages.push({ id: item.uuid, role: 'assistant', text: block.text });
                } else if (
                  block.type === 'tool_use' &&
                  typeof block.id === 'string' &&
                  typeof block.name === 'string'
                ) {
                  const tool: HistoryToolEntry = {
                    id: block.id,
                    role: 'tool',
                    name: block.name,
                    input: asRecord(block.input),
                  };
                  messages.push(tool);
                  toolCalls.set(block.id, tool);
                }
              }
            }
            const text = typeof content === 'string' ? content : '';
            if (text) messages.push({ id: item.uuid, role: 'assistant', text });
          } else {
            if (Array.isArray(content)) {
              for (const rawBlock of content) {
                const block = asRecord(rawBlock);
                if (block.type !== 'tool_result' || typeof block.tool_use_id !== 'string') continue;
                const tool = toolCalls.get(block.tool_use_id);
                if (!tool) continue;
                tool.output = textContent(block.content);
                tool.isError = block.is_error === true;
              }
            }
            const text = textContent(content);
            const images = Array.isArray(content)
              ? content.flatMap((raw): ImageAttachment[] => {
                  const block = asRecord(raw);
                  const source = asRecord(block.source);
                  return block.type === 'image' &&
                    source.type === 'base64' &&
                    typeof source.data === 'string' &&
                    ['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(
                      String(source.media_type),
                    )
                    ? [
                        {
                          mimeType: source.media_type as ImageAttachment['mimeType'],
                          data: source.data,
                        },
                      ]
                    : [];
                })
              : [];
            if (text || images.length)
              messages.push({
                id: item.uuid,
                role: 'user',
                text,
                ...(images.length && { images }),
              });
          }
        }
        this.out.push({ type: 'history', messages });
      }
      for await (const message of this.claude) {
        for (const event of mapSdkMessage(message)) this.out.push(event);
        if (message.type === 'result') await this.reportContext();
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

  /** Asks the CLI for its own context figures after a turn; silent when it cannot answer. */
  private async reportContext(): Promise<void> {
    try {
      const usage = await this.claude.getContextUsage({ detail: 'summary' });
      if (usage.maxTokens > 0)
        this.out.push({
          type: 'context_usage',
          usedTokens: usage.totalTokens,
          maxTokens: usage.maxTokens,
        });
    } catch {
      // The CLI does not report context use; the indicator stays hidden.
    }
  }
}
