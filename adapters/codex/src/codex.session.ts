import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import { AsyncQueue } from '@luna/adapter-core';
import type {
  CliSession,
  ImageAttachment,
  CommandInfo,
  ModelInfo,
  PermissionDecision,
  SessionHistoryEntry,
  SessionEvent,
  StartSessionOptions,
  UsageInfo,
  UsageWindow,
} from '@luna/shared';

/** Reasoning effort levels accepted by `turn/start` in the Codex app-server. */
export const CODEX_EFFORT_LEVELS = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'xhigh', label: 'Extra high' },
] as const;

type JsonObject = Record<string, unknown>;
const object = (value: unknown): JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as JsonObject) : {};

export class CodexSession implements CliSession {
  private readonly out = new AsyncQueue<SessionEvent>();
  private readonly child: ChildProcessWithoutNullStreams;
  private readonly pending = new Map<
    number,
    { resolve(value: JsonObject): void; reject(error: Error): void }
  >();
  private readonly approvals = new Map<
    string,
    { id: string | number; mcp: boolean; questions?: Array<{ id: string; question: string }> }
  >();
  private nextId = 0;
  private threadId = '';
  private turnId = '';
  private closed = false;
  private readonly ready: Promise<void>;
  private permissionMode: string | undefined;
  private effort: string | undefined;
  private model: string | undefined;

  constructor(
    executablePath: string,
    private readonly options: StartSessionOptions,
  ) {
    this.permissionMode = options.permissionMode;
    if (
      this.permissionMode &&
      !['untrusted', 'on-request', 'never'].includes(this.permissionMode)
    ) {
      throw new Error('Unknown Codex approval policy.');
    }
    const isBatch = process.platform === 'win32' && /\.(cmd|bat)$/i.test(executablePath);
    this.child = spawn(
      isBatch ? (process.env['ComSpec'] ?? 'cmd.exe') : executablePath,
      isBatch ? ['/d', '/c', executablePath, 'app-server'] : ['app-server'],
      {
        cwd: options.cwd,
        windowsHide: true,
        stdio: 'pipe',
      },
    );
    this.child.stderr.resume();
    this.child.stdin.on('error', () => this.fail('Codex input stream failed.'));
    createInterface({ input: this.child.stdout }).on('line', (line) => this.onLine(line));
    this.child.on('error', () => this.fail('Could not start Codex.'));
    this.child.on('exit', () => this.fail('Codex app-server exited.'));
    this.ready = this.initialize();
    void this.ready.catch((error: unknown) =>
      this.fail(error instanceof Error ? error.message : 'Codex initialization failed.'),
    );
  }

  events(): AsyncIterable<SessionEvent> {
    return this.out;
  }

  send(text: string, images: ImageAttachment[] = []): void {
    const sandboxPolicy =
      this.permissionMode === 'never' ? { type: 'dangerFullAccess' } : undefined;
    void this.ready
      .then(() =>
        this.request('turn/start', {
          threadId: this.threadId,
          input: [
            { type: 'text', text, text_elements: [] },
            ...images.map((image) => ({
              type: 'image',
              url: `data:${image.mimeType};base64,${image.data}`,
            })),
          ],
          ...(this.permissionMode && { approvalPolicy: this.permissionMode }),
          ...(sandboxPolicy && { sandboxPolicy }),
          ...(this.effort && { effort: this.effort }),
          ...(this.model && { model: this.model }),
        }),
      )
      .catch(() => {
        this.out.push({ type: 'error', message: 'Could not start Codex turn.' });
        this.out.push({ type: 'turn_completed', isError: true });
      });
  }

  respondToPermission(requestId: string, decision: PermissionDecision): void {
    const pending = this.approvals.get(requestId);
    if (!pending) return;
    this.approvals.delete(requestId);
    if (pending.questions) {
      const answers = Object.fromEntries(
        pending.questions.flatMap(({ id, question }) => {
          const answer = decision.behavior === 'allow' ? decision.answers?.[question] : undefined;
          return answer ? [[id, { answers: [answer] }]] : [];
        }),
      );
      this.write({ id: pending.id, result: { answers } });
      return;
    }
    const answer = decision.behavior === 'allow' ? 'accept' : 'decline';
    this.write({
      id: pending.id,
      result: pending.mcp ? { action: answer, content: null } : { decision: answer },
    });
  }

  async interrupt(): Promise<void> {
    await this.ready;
    if (this.turnId)
      await this.request('turn/interrupt', { threadId: this.threadId, turnId: this.turnId });
  }

  async setPermissionMode(modeId: string): Promise<void> {
    if (!['untrusted', 'on-request', 'never'].includes(modeId))
      throw new Error('Unknown Codex approval policy.');
    if (this.turnId) throw new Error('Cannot change approval policy during an active turn.');
    this.permissionMode = modeId;
  }

  /** Codex exposes skills (invoked as `$name`); its slash commands are not available to clients. */
  async listCommands(): Promise<CommandInfo[]> {
    await this.ready;
    const result = await this.request('skills/list', { cwds: [this.options.cwd] });
    const entries = Array.isArray(result.data) ? result.data : [];
    return entries.flatMap((entry) => {
      const skills = object(entry).skills;
      return (Array.isArray(skills) ? skills : []).flatMap((raw) => {
        const s = object(raw);
        if (s.enabled === false || typeof s.name !== 'string') return [];
        const description =
          typeof s.shortDescription === 'string'
            ? s.shortDescription
            : typeof s.description === 'string'
              ? s.description
              : '';
        const origin: CommandInfo['origin'] = typeof s.pluginId === 'string' ? 'plugin' : 'skill';
        return [{ name: s.name, insert: `$${s.name} `, description, origin }];
      });
    });
  }

  async getUsage(): Promise<UsageInfo | null> {
    await this.ready;
    const result = await this.request('account/rateLimits/read', {});
    const limits = object(result.rateLimits);
    const windows: UsageWindow[] = [];
    for (const raw of [limits.primary, limits.secondary]) {
      const w = object(raw);
      if (typeof w.usedPercent !== 'number') continue;
      const minutes = typeof w.windowDurationMins === 'number' ? w.windowDurationMins : 0;
      windows.push({
        id: minutes > 0 && minutes <= 720 ? 'five_hour' : 'weekly',
        usedPercent: w.usedPercent,
        resetsAt: typeof w.resetsAt === 'number' ? w.resetsAt * 1000 : null,
      });
    }
    return windows.length > 0 ? { windows } : null;
  }

  async listModels(): Promise<ModelInfo[]> {
    await this.ready;
    const result = await this.request('model/list', {});
    const list = Array.isArray(result.data) ? result.data : [];
    return list.flatMap((raw) => {
      const m = object(raw);
      if (m.hidden === true || typeof m.model !== 'string') return [];
      const label = typeof m.displayName === 'string' ? m.displayName : m.model;
      return [
        {
          id: m.model,
          label,
          ...(typeof m.description === 'string' && { description: m.description }),
          ...(Array.isArray(m.supportedReasoningEfforts) && {
            supportedEfforts: m.supportedReasoningEfforts.flatMap((option) => {
              const effort = object(option).reasoningEffort;
              return typeof effort === 'string' ? [effort] : [];
            }),
          }),
        },
      ];
    });
  }

  setModel(modelId: string): Promise<void> {
    this.model = modelId;
    return Promise.resolve();
  }

  setEffort(effortId: string): Promise<void> {
    if (!CODEX_EFFORT_LEVELS.some((level) => level.id === effortId))
      return Promise.reject(new Error('Unknown Codex effort level.'));
    this.effort = effortId;
    return Promise.resolve();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.child.kill();
    this.finish();
  }

  private async initialize(): Promise<void> {
    await this.request('initialize', {
      clientInfo: { name: 'luna', title: 'Luna', version: '0.0.0' },
    });
    this.write({ method: 'initialized' });
    const sandbox =
      this.permissionMode === 'never'
        ? 'danger-full-access'
        : this.permissionMode
          ? 'workspace-write'
          : undefined;
    const result = await this.request(
      this.options.resumeSessionId ? 'thread/resume' : 'thread/start',
      {
        cwd: this.options.cwd,
        ...(this.options.resumeSessionId && { threadId: this.options.resumeSessionId }),
        // Codex reads the name as a config key path, so a hyphen would break it.
        ...(this.options.mcpServers?.length && {
          config: {
            mcp_servers: Object.fromEntries(
              this.options.mcpServers.map((m) => [
                m.name.replace(/\W/g, '_'),
                { url: m.url, http_headers: m.headers },
              ]),
            ),
          },
        }),
        ...(this.permissionMode && { approvalPolicy: this.permissionMode }),
        ...(sandbox && { sandbox }),
      },
    );
    this.threadId = String(object(result.thread).id ?? '');
    if (!this.threadId) throw new Error('Codex did not return a thread id.');
    this.out.push({
      type: 'session_started',
      sessionId: this.threadId,
      permissionMode: typeof result.approvalPolicy === 'string' ? result.approvalPolicy : '',
    });
    if (this.options.resumeSessionId) {
      this.out.push({ type: 'history', messages: await this.readHistory() });
    }
  }

  private async readHistory(): Promise<SessionHistoryEntry[]> {
    const messages: SessionHistoryEntry[] = [];
    let cursor: string | undefined;
    const cursors = new Set<string>();
    do {
      const result = await this.request('thread/turns/list', {
        threadId: this.threadId,
        ...(cursor && { cursor }),
        limit: 50,
        sortDirection: 'asc',
        itemsView: 'full',
      });
      if (!Array.isArray(result.data)) throw new Error('Codex returned invalid thread history.');
      for (const rawTurn of result.data) {
        const turn = object(rawTurn);
        if (!Array.isArray(turn.items)) continue;
        for (const rawItem of turn.items) {
          const item = object(rawItem);
          if (typeof item.id !== 'string') continue;
          if (item.type === 'agentMessage' && typeof item.text === 'string') {
            const questions =
              item.delivery === 'async' && Array.isArray(item.questions)
                ? item.questions
                    .map(object)
                    .flatMap((question) =>
                      typeof question.title === 'string'
                        ? [
                            {
                              title: question.title,
                              options: Array.isArray(question.options)
                                ? question.options.filter(
                                    (option): option is string => typeof option === 'string',
                                  )
                                : [],
                            },
                          ]
                        : [],
                    )
                : [];
            messages.push({
              id: item.id,
              role: 'assistant',
              text: item.text,
              ...(questions.length && { questions }),
            });
          } else if (item.type === 'userMessage' && Array.isArray(item.content)) {
            const text = item.content
              .map((rawContent) => object(rawContent))
              .filter((content) => content.type === 'text' && typeof content.text === 'string')
              .map((content) => content.text as string)
              .join('');
            const images = item.content.flatMap((rawContent): ImageAttachment[] => {
              const content = object(rawContent);
              const match =
                typeof content.url === 'string'
                  ? /^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/.exec(content.url)
                  : null;
              return match
                ? [{ mimeType: match[1] as ImageAttachment['mimeType'], data: match[2] as string }]
                : [];
            });
            if (text || images.length)
              messages.push({ id: item.id, role: 'user', text, ...(images.length && { images }) });
          } else if (item.type === 'commandExecution' || item.type === 'fileChange') {
            messages.push({
              id: item.id,
              role: 'tool',
              name: item.type,
              input: item,
              ...(typeof item.aggregatedOutput === 'string' && { output: item.aggregatedOutput }),
              ...(item.status === 'failed' || item.status === 'declined'
                ? { isError: true }
                : { isError: false }),
            });
          }
        }
      }
      const nextCursor = result.nextCursor;
      if (typeof nextCursor !== 'string' || !nextCursor) break;
      if (cursors.has(nextCursor)) throw new Error('Codex repeated a thread history cursor.');
      cursors.add(nextCursor);
      cursor = nextCursor;
    } while (cursor);
    return messages;
  }

  private request(method: string, params: JsonObject): Promise<JsonObject> {
    if (this.closed) return Promise.reject(new Error('Session closed.'));
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.write({ id, method, params });
    });
  }

  private write(message: JsonObject): void {
    if (!this.closed) this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  private onLine(line: string): void {
    let msg: JsonObject;
    try {
      msg = object(JSON.parse(line));
    } catch {
      return;
    }
    if (typeof msg.id === 'number' && typeof msg.method !== 'string') {
      const pending = this.pending.get(msg.id);
      if (!pending) return;
      this.pending.delete(msg.id);
      if (msg.error) pending.reject(new Error('Codex request failed.'));
      else pending.resolve(object(msg.result));
      return;
    }
    const params = object(msg.params);
    if (typeof msg.method !== 'string') return;
    if (typeof msg.id === 'string' || typeof msg.id === 'number') {
      if (params.threadId !== this.threadId) {
        this.write({ id: msg.id, error: { code: -32600, message: 'Unknown thread' } });
        return;
      }
      if (
        msg.method === 'item/commandExecution/requestApproval' ||
        msg.method === 'item/fileChange/requestApproval' ||
        msg.method === 'item/tool/requestUserInput' ||
        msg.method === 'mcpServer/elicitation/request'
      ) {
        const requestId = `codex-${String(msg.id)}`;
        const mcp = msg.method === 'mcpServer/elicitation/request';
        const isQuestion = msg.method === 'item/tool/requestUserInput';
        const questions =
          isQuestion && Array.isArray(params.questions)
            ? params.questions
                .map(object)
                .filter((q) => typeof q.id === 'string' && typeof q.question === 'string')
            : [];
        this.approvals.set(requestId, {
          id: msg.id,
          mcp,
          ...(isQuestion && {
            questions: questions.map((q) => ({ id: String(q.id), question: String(q.question) })),
          }),
        });
        this.out.push({
          type: 'permission_request',
          request: {
            id: requestId,
            toolName: isQuestion
              ? 'AskUserQuestion'
              : mcp
                ? `mcp:${String(params.serverName ?? '')}`
                : msg.method.includes('commandExecution')
                  ? 'commandExecution'
                  : 'fileChange',
            input: isQuestion
              ? {
                  questions: questions.map((q) => ({
                    ...q,
                    options: Array.isArray(q.options) ? q.options : [],
                  })),
                }
              : params,
            ...(typeof params.itemId === 'string' && { toolCallId: params.itemId }),
            canAlwaysAllow: false,
          },
        });
      } else this.write({ id: msg.id, error: { code: -32601, message: 'Unsupported request' } });
      return;
    }
    if (params.threadId !== this.threadId) return;
    if (msg.method === 'thread/tokenUsage/updated') {
      const usage = object(params.tokenUsage);
      const used = object(usage.last).totalTokens;
      const max = usage.modelContextWindow;
      if (typeof used === 'number' && typeof max === 'number' && max > 0)
        this.out.push({ type: 'context_usage', usedTokens: used, maxTokens: max });
    }
    if (msg.method === 'turn/started') this.turnId = String(object(params.turn).id ?? '');
    if (msg.method === 'item/agentMessage/delta' && typeof params.delta === 'string')
      this.out.push({ type: 'text_delta', text: params.delta });
    if (msg.method === 'item/completed') {
      const item = object(params.item);
      if (
        item.type === 'agentMessage' &&
        typeof item.text === 'string' &&
        typeof item.id === 'string'
      ) {
        const questions =
          item.delivery === 'async' && Array.isArray(item.questions)
            ? item.questions
                .map(object)
                .flatMap((question) =>
                  typeof question.title === 'string'
                    ? [
                        {
                          title: question.title,
                          options: Array.isArray(question.options)
                            ? question.options.filter(
                                (option): option is string => typeof option === 'string',
                              )
                            : [],
                        },
                      ]
                    : [],
                )
            : [];
        this.out.push({
          type: 'message',
          id: item.id,
          text: item.text,
          ...(questions.length && { questions }),
        });
      }
      if (
        (item.type === 'commandExecution' || item.type === 'fileChange') &&
        typeof item.id === 'string'
      )
        this.out.push({
          type: 'tool_result',
          toolCallId: item.id,
          output: typeof item.aggregatedOutput === 'string' ? item.aggregatedOutput : '',
          isError: item.status === 'failed' || item.status === 'declined',
        });
    }
    if (msg.method === 'item/started') {
      const item = object(params.item);
      if (
        (item.type === 'commandExecution' || item.type === 'fileChange') &&
        typeof item.id === 'string'
      )
        this.out.push({ type: 'tool_call', id: item.id, name: item.type, input: item });
    }
    if (msg.method === 'turn/completed') {
      const turn = object(params.turn);
      this.turnId = '';
      this.out.push({ type: 'turn_completed', isError: turn.status !== 'completed' });
    }
  }

  private fail(message: string): void {
    if (this.closed) return;
    this.out.push({ type: 'error', message });
    this.closed = true;
    this.child.kill();
    this.finish();
  }

  private finish(): void {
    for (const pending of this.pending.values()) pending.reject(new Error('Codex session closed.'));
    this.pending.clear();
    this.approvals.clear();
    this.out.close();
  }
}
