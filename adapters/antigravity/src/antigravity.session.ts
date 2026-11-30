import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import { AsyncQueue } from '@luna/adapter-core';
import { acpForm, acpFormResponse, acpMcpServers } from '@luna/shared';
import type {
  CliSession,
  ImageAttachment,
  CommandInfo,
  ModelInfo,
  PermissionDecision,
  PermissionModeInfo,
  SessionEvent,
  SessionHistoryEntry,
  StartSessionOptions,
  UsageInfo,
} from '@luna/shared';

import { readUsage } from './antigravity.usage';

/** Not an ACP mode: it mirrors the `--dangerously-skip-permissions` flag, which only applies at launch. */
const BYPASS_MODE = 'bypass';

/** Permission modes as as `agy acp` lists them in `session/new`. */
export const ANTIGRAVITY_MODES: readonly PermissionModeInfo[] = [
  {
    id: 'default',
    label: 'Default',
    description: 'Ask before edits and commands, per your permission settings.',
    skipsApproval: false,
  },
  {
    id: 'accept-edits',
    label: 'Accept edits',
    description: 'Approve file edits in the workspace without asking.',
    skipsApproval: true,
  },
  {
    id: 'auto',
    label: 'Auto',
    description: 'Approve edits and safe commands; ask before irreversible actions.',
    skipsApproval: true,
  },
  {
    id: 'plan',
    label: 'Plan',
    description: 'Plan carefully before executing a task.',
    skipsApproval: false,
  },
  {
    id: BYPASS_MODE,
    label: 'Allow all',
    description:
      'Run every tool without asking, including commands (agy --dangerously-skip-permissions). Switching restarts the session.',
    skipsApproval: true,
  },
];

/** Values of the `thought_level` option in `agy acp`. */
export const ANTIGRAVITY_EFFORT_LEVELS = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'xhigh', label: 'Extra high' },
] as const;

type JsonObject = Record<string, unknown>;
const object = (value: unknown): JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as JsonObject) : {};
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const AUTH_REQUIRED = -32000;
const INITIALIZE = {
  protocolVersion: 1,
  clientCapabilities: { elicitation: { form: {} } },
  clientInfo: { name: 'luna', title: 'Luna', version: '0.0.0' },
};

/**
 * Gives the diff view what it expects for a whole-file write; every other tool
 * keeps the name and arguments the CLI reported.
 */
function toolView(update: JsonObject): { name: string; input: JsonObject } {
  const name = text(update.name) || text(update.kind) || 'tool';
  const input = object(update.rawInput ?? update.args);
  if (name === 'write_file' && typeof input.Path === 'string') {
    return { name: 'Write', input: { file_path: input.Path, content: text(input.Content) } };
  }
  return { name, input };
}

function toolOutput(update: JsonObject): string {
  const raw = update.rawOutput;
  if (typeof raw === 'string') return raw;
  const output = object(raw).output;
  if (typeof output === 'string') return output;
  const content = Array.isArray(update.content) ? update.content : [];
  return content
    .map((item) => text(object(object(item).content).text))
    .filter(Boolean)
    .join('\n');
}

export class AntigravitySession implements CliSession {
  private readonly out = new AsyncQueue<SessionEvent>();
  private child: ChildProcessWithoutNullStreams;
  private readonly pending = new Map<
    number,
    { resolve(value: JsonObject): void; reject(error: Error & { code?: number }): void }
  >();
  private readonly approvals = new Map<
    string,
    { rpcId: string | number; options: Array<{ id: string; kind: string }> }
  >();
  private readonly forms = new Map<
    string,
    { rpcId: string | number; fields: NonNullable<ReturnType<typeof acpForm>>['fields'] }
  >();
  private nextId = 0;
  private sessionId = '';
  private closed = false;
  private readonly ready: Promise<void>;
  private modeChange: Promise<void> = Promise.resolve();
  private permissionMode: string | undefined;
  private model: string | undefined;
  private effort: string | undefined;
  private models: ModelInfo[] = [];
  private commands: CommandInfo[] = [];
  private reply = '';
  private replyCount = 0;
  private history: SessionHistoryEntry[] | undefined;

  constructor(
    private readonly executablePath: string,
    private readonly options: StartSessionOptions,
  ) {
    this.permissionMode = options.permissionMode;
    if (this.permissionMode && !ANTIGRAVITY_MODES.some((mode) => mode.id === this.permissionMode)) {
      throw new Error('Unknown Antigravity permission mode.');
    }
    this.child = this.launch();
    this.ready = this.initialize();
    void this.ready.catch((error: unknown) =>
      this.fail(error instanceof Error ? error.message : 'Antigravity initialization failed.'),
    );
  }

  /** Spawns `agy acp`; the skip-permissions flag is only honoured at launch. */
  private launch(): ChildProcessWithoutNullStreams {
    const args =
      this.permissionMode === BYPASS_MODE ? ['acp', '--dangerously-skip-permissions'] : ['acp'];
    const child = spawn(this.executablePath, args, {
      cwd: this.options.cwd,
      windowsHide: true,
      stdio: 'pipe',
    });
    const current = (): boolean => child === this.child;
    child.stderr.resume();
    child.stdin.on('error', () => current() && this.fail('Antigravity input stream failed.'));
    createInterface({ input: child.stdout }).on('line', (line) => current() && this.onLine(line));
    child.on('error', () => current() && this.fail('Could not start Antigravity.'));
    child.on('exit', () => current() && this.fail('Antigravity exited.'));
    return child;
  }

  events(): AsyncIterable<SessionEvent> {
    return this.out;
  }

  send(prompt: string, images: ImageAttachment[] = []): void {
    void this.ready
      .then(() => this.modeChange)
      .then(() =>
        this.request('session/prompt', {
          sessionId: this.sessionId,
          prompt: [
            { type: 'text', text: prompt },
            ...images.map((image) => ({
              type: 'image',
              mimeType: image.mimeType,
              data: image.data,
            })),
          ],
        }),
      )
      .then((result) => {
        this.flushReply();
        const reason = text(result.stopReason);
        this.out.push({
          type: 'turn_completed',
          isError: reason !== 'end_turn' && reason !== 'cancelled' && reason !== 'max_tokens',
        });
      })
      .catch(() => {
        this.flushReply();
        this.out.push({ type: 'error', message: 'Could not run the Antigravity turn.' });
        this.out.push({ type: 'turn_completed', isError: true });
      });
  }

  respondToPermission(requestId: string, decision: PermissionDecision): void {
    const form = this.forms.get(requestId);
    if (form) {
      this.forms.delete(requestId);
      this.write({ id: form.rpcId, result: acpFormResponse(form.fields, decision) });
      return;
    }
    const approval = this.approvals.get(requestId);
    if (!approval) return;
    this.approvals.delete(requestId);
    const wanted =
      decision.behavior === 'allow'
        ? decision.alwaysAllow
          ? ['allow_always', 'allow_once']
          : ['allow_once', 'allow_always']
        : ['reject_once', 'reject_always'];
    const choice = wanted
      .map((kind) => approval.options.find((option) => option.kind === kind))
      .find((option) => option !== undefined);
    this.write({
      id: approval.rpcId,
      result: {
        outcome: choice ? { outcome: 'selected', optionId: choice.id } : { outcome: 'cancelled' },
      },
    });
  }

  async interrupt(): Promise<void> {
    await this.ready;
    this.write({ method: 'session/cancel', params: { sessionId: this.sessionId } });
  }

  setPermissionMode(modeId: string): Promise<void> {
    if (!ANTIGRAVITY_MODES.some((mode) => mode.id === modeId))
      return Promise.reject(new Error('Unknown Antigravity permission mode.'));
    const next = this.modeChange.then(() => this.applyPermissionMode(modeId));
    this.modeChange = next.catch(() => undefined);
    return next;
  }

  private async applyPermissionMode(modeId: string): Promise<void> {
    await this.ready;
    if (this.permissionMode === modeId) return;
    if ((modeId === BYPASS_MODE) !== (this.permissionMode === BYPASS_MODE)) {
      try {
        await this.restart(modeId);
      } catch (error) {
        this.fail('Could not restart Antigravity.');
        throw error;
      }
      return;
    }
    if (modeId !== BYPASS_MODE)
      await this.request('session/set_mode', { sessionId: this.sessionId, modeId });
    this.permissionMode = modeId;
  }

  /** Relaunches `agy acp` with or without the skip flag and reloads the same session silently. */
  private async restart(modeId: string): Promise<void> {
    const old = this.child;
    this.permissionMode = modeId;
    this.approvals.clear();
    for (const pending of this.pending.values()) pending.reject(new Error('Session restarted.'));
    this.pending.clear();
    this.child = this.launch();
    old.kill();
    await this.request('initialize', INITIALIZE);
    this.history = [];
    try {
      await this.request('session/load', {
        sessionId: this.sessionId,
        cwd: this.options.cwd,
        mcpServers: acpMcpServers(this.options.mcpServers),
      });
    } finally {
      this.history = undefined;
    }
    if (modeId !== BYPASS_MODE)
      await this.request('session/set_mode', { sessionId: this.sessionId, modeId });
    if (this.model) await this.writeOption('model', this.model);
    if (this.effort) await this.writeOption('thought_level', this.effort);
  }

  async setEffort(effortId: string): Promise<void> {
    if (!ANTIGRAVITY_EFFORT_LEVELS.some((level) => level.id === effortId))
      throw new Error('Unknown Antigravity effort level.');
    this.effort = effortId;
    await this.setOption('thought_level', effortId);
  }

  async listModels(): Promise<ModelInfo[]> {
    await this.ready;
    return this.models;
  }

  async listCommands(): Promise<CommandInfo[]> {
    await this.ready;
    return this.commands;
  }

  /** `agy acp` has no quota, so the plan limits come from `agy -p /usage`. */
  getUsage(): Promise<UsageInfo | null> {
    return readUsage(this.executablePath, this.options.cwd);
  }

  setModel(modelId: string): Promise<void> {
    this.model = modelId;
    return this.setOption('model', modelId);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.child.kill();
    this.finish();
  }

  private async setOption(configId: string, value: string): Promise<void> {
    await this.ready;
    await this.modeChange;
    await this.writeOption(configId, value);
  }

  private async writeOption(configId: string, value: string): Promise<void> {
    await this.request('session/set_config_option', {
      sessionId: this.sessionId,
      configId,
      value,
    });
  }

  private async initialize(): Promise<void> {
    await this.request('initialize', INITIALIZE);
    const resuming = this.options.resumeSessionId;
    if (resuming) this.history = [];
    let result: JsonObject;
    try {
      result = await this.request(resuming ? 'session/load' : 'session/new', {
        ...(resuming && { sessionId: resuming }),
        cwd: this.options.cwd,
        mcpServers: acpMcpServers(this.options.mcpServers),
      });
    } catch (error) {
      if ((error as { code?: number }).code === AUTH_REQUIRED)
        throw new Error('Antigravity is not logged in. Run `agy` in a terminal to sign in.', {
          cause: error,
        });
      throw error;
    }
    this.sessionId = resuming ?? text(result.sessionId);
    if (!this.sessionId) throw new Error('Antigravity did not return a session id.');
    this.readModels(result);
    const modes = object(result.modes);
    const current = text(modes.currentModeId);
    if (
      this.permissionMode &&
      this.permissionMode !== BYPASS_MODE &&
      this.permissionMode !== current
    ) {
      await this.request('session/set_mode', {
        sessionId: this.sessionId,
        modeId: this.permissionMode,
      });
    }
    this.out.push({
      type: 'session_started',
      sessionId: this.sessionId,
      permissionMode: this.permissionMode ?? current,
    });
    if (this.history) {
      this.out.push({ type: 'history', messages: this.history });
      this.history = undefined;
    }
  }

  private readModels(result: JsonObject): void {
    const options = Array.isArray(result.configOptions) ? result.configOptions : [];
    const model = options.map(object).find((option) => option.id === 'model');
    const values = Array.isArray(model?.options) ? model.options : [];
    this.models = values.flatMap((raw) => {
      const option = object(raw);
      return typeof option.value === 'string'
        ? [{ id: option.value, label: text(option.name) || option.value }]
        : [];
    });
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
    if (!this.closed) this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  }

  private onLine(line: string): void {
    let msg: JsonObject;
    try {
      msg = object(JSON.parse(line));
    } catch {
      return;
    }
    const method = msg.method;
    if (typeof method !== 'string') {
      if (typeof msg.id !== 'number') return;
      const pending = this.pending.get(msg.id);
      if (!pending) return;
      this.pending.delete(msg.id);
      if (msg.error) {
        const error = object(msg.error);
        pending.reject(
          Object.assign(new Error('Antigravity request failed.'), {
            code: typeof error.code === 'number' ? error.code : undefined,
          }),
        );
      } else pending.resolve(object(msg.result));
      return;
    }
    const params = object(msg.params);
    if (typeof msg.id === 'string' || typeof msg.id === 'number') {
      if (method === 'elicitation/create' && params.sessionId === this.sessionId) {
        const form = acpForm(params);
        if (!form) {
          this.write({ id: msg.id, result: { action: 'decline' } });
          return;
        }
        const requestId = `agy-form-${String(msg.id)}`;
        this.forms.set(requestId, { rpcId: msg.id, fields: form.fields });
        this.flushReply();
        this.out.push({
          type: 'permission_request',
          request: {
            id: requestId,
            toolName: 'AskUserQuestion',
            input: { questions: form.questions },
            canAlwaysAllow: false,
            ...(typeof params.toolCallId === 'string' && { toolCallId: params.toolCallId }),
          },
        });
        return;
      }
      if (method === 'session/request_permission' && params.sessionId === this.sessionId) {
        this.onPermission(msg.id, params);
      } else this.write({ id: msg.id, error: { code: -32601, message: 'Unsupported request' } });
      return;
    }
    if (method === 'session/update') this.onUpdate(object(params.update));
  }

  private onPermission(rpcId: string | number, params: JsonObject): void {
    const call = object(params.toolCall);
    const options = (Array.isArray(params.options) ? params.options : []).flatMap((raw) => {
      const option = object(raw);
      return typeof option.optionId === 'string'
        ? [{ id: option.optionId, kind: text(option.kind) }]
        : [];
    });
    const requestId = `agy-${String(rpcId)}`;
    this.approvals.set(requestId, { rpcId, options });
    this.flushReply();
    const { name, input } = toolView(call);
    this.out.push({
      type: 'permission_request',
      request: {
        id: requestId,
        toolName: name,
        input,
        ...(typeof call.toolCallId === 'string' && { toolCallId: call.toolCallId }),
        ...(typeof call.title === 'string' && { title: call.title }),
        canAlwaysAllow: options.some((option) => option.kind === 'allow_always'),
      },
    });
  }

  private onUpdate(update: JsonObject): void {
    const kind = text(update.sessionUpdate);
    if (kind === 'available_commands_update') {
      const list = Array.isArray(update.availableCommands) ? update.availableCommands : [];
      this.commands = list.flatMap((raw) => {
        const command = object(raw);
        if (typeof command.name !== 'string') return [];
        const hint = object(command.input).hint;
        return [
          {
            name: command.name,
            insert: `/${command.name} `,
            description: text(command.description),
            ...(typeof hint === 'string' && { argumentHint: hint }),
            origin: 'cli' as const,
          },
        ];
      });
      return;
    }
    if (kind === 'usage_update') {
      const used = update.used;
      const size = update.size;
      if (typeof used === 'number' && typeof size === 'number' && size > 0)
        this.out.push({ type: 'context_usage', usedTokens: used, maxTokens: size });
      return;
    }
    if (this.history) {
      this.replay(kind, update);
      return;
    }
    if (kind === 'agent_message_chunk') {
      const chunk = text(object(update.content).text);
      if (!chunk) return;
      this.reply += chunk;
      this.out.push({ type: 'text_delta', text: chunk });
    } else if (kind === 'tool_call') {
      this.flushReply();
      const { name, input } = toolView(update);
      this.out.push({ type: 'tool_call', id: text(update.toolCallId), name, input });
    } else if (kind === 'tool_call_update') {
      const status = text(update.status);
      if (status === 'completed' || status === 'failed') {
        this.out.push({
          type: 'tool_result',
          toolCallId: text(update.toolCallId),
          output: toolOutput(update),
          isError: status === 'failed',
        });
      }
    }
  }

  /** Folds the history `session/load` replays into entries. */
  private replay(kind: string, update: JsonObject): void {
    const history = this.history;
    if (!history) return;
    const block = object(update.content);
    if (
      kind === 'user_message_chunk' &&
      block.type === 'image' &&
      typeof block.data === 'string' &&
      ['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(String(block.mimeType))
    ) {
      const image: ImageAttachment = {
        mimeType: block.mimeType as ImageAttachment['mimeType'],
        data: block.data,
      };
      const last = history[history.length - 1];
      if (last?.role === 'user' && last.id.startsWith('agy-replay-text'))
        (last.images ??= []).push(image);
      else
        history.push({
          id: `agy-replay-text-${history.length}`,
          role: 'user',
          text: '',
          images: [image],
        });
      return;
    }
    const chunk = text(object(update.content).text);
    const role = kind === 'user_message_chunk' ? 'user' : 'assistant';
    if ((kind === 'user_message_chunk' || kind === 'agent_message_chunk') && chunk) {
      const last = history[history.length - 1];
      if (last && last.role === role && last.id.startsWith('agy-replay-text')) {
        (last as { text: string }).text += chunk;
      } else history.push({ id: `agy-replay-text-${history.length}`, role, text: chunk });
    } else if (kind === 'tool_call') {
      const { name, input } = toolView(update);
      history.push({ id: text(update.toolCallId), role: 'tool', name, input });
    } else if (kind === 'tool_call_update') {
      const entry = history.find((e) => e.role === 'tool' && e.id === text(update.toolCallId));
      const status = text(update.status);
      if (entry && entry.role === 'tool' && (status === 'completed' || status === 'failed')) {
        entry.output = toolOutput(update);
        entry.isError = status === 'failed';
      }
    }
  }

  /** Emits the streamed assistant text as one finished message. */
  private flushReply(): void {
    if (!this.reply) return;
    this.out.push({ type: 'message', id: `agy-msg-${++this.replyCount}`, text: this.reply });
    this.reply = '';
  }

  private fail(message: string): void {
    if (this.closed) return;
    this.out.push({ type: 'error', message });
    this.closed = true;
    this.child.kill();
    this.finish();
  }

  private finish(): void {
    for (const pending of this.pending.values()) pending.reject(new Error('Session closed.'));
    this.pending.clear();
    this.approvals.clear();
    this.out.close();
  }
}
