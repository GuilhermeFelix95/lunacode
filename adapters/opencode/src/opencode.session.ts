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

/**
 * The agents `opencode acp` offers in its `mode` option. Which tools ask for approval is
 * decided by the user's OpenCode permission config, not by these modes.
 */
export const OPENCODE_MODES: readonly PermissionModeInfo[] = [
  {
    id: 'build',
    label: 'Build',
    description: 'Runs tools under the permissions set in your OpenCode config.',
    skipsApproval: false,
  },
  {
    id: 'plan',
    label: 'Plan',
    description: 'Read-only agent for exploring the codebase and planning work.',
    skipsApproval: false,
  },
];

type JsonObject = Record<string, unknown>;
const object = (value: unknown): JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as JsonObject) : {};
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const INITIALIZE = {
  protocolVersion: 1,
  clientCapabilities: { elicitation: { form: {} } },
  clientInfo: { name: 'luna', title: 'Luna', version: '0.0.0' },
};

/**
 * Gives the diff view what it expects for a file write or edit; every other tool keeps
 * the name and arguments the CLI reported.
 */
function toolView(name: string, input: JsonObject): { name: string; input: JsonObject } {
  if (name === 'write' && typeof input.path === 'string') {
    return { name: 'Write', input: { file_path: input.path, content: text(input.content) } };
  }
  if (name === 'edit' && typeof input.path === 'string') {
    return {
      name: 'Edit',
      input: {
        file_path: input.path,
        old_string: text(input.oldString),
        new_string: text(input.newString),
      },
    };
  }
  return { name, input };
}

function toolOutput(update: JsonObject): string {
  const raw = update.rawOutput;
  if (typeof raw === 'string') return raw;
  const content = Array.isArray(update.content) ? update.content : [];
  return content
    .map((item) => text(object(object(item).content).text))
    .filter(Boolean)
    .join('\n');
}

/** A command that ran but exited non-zero still reports `completed`; the exit code tells. */
function toolFailed(update: JsonObject): boolean {
  if (text(update.status) === 'failed') return true;
  const exit = object(object(update.rawOutput).metadata).exit;
  return typeof exit === 'number' && exit !== 0;
}

export class OpenCodeSession implements CliSession {
  private readonly out = new AsyncQueue<SessionEvent>();
  private readonly child: ChildProcessWithoutNullStreams;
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
  /** Tool calls the CLI announced; the full arguments only arrive in later updates. */
  private readonly calls = new Map<string, { name: string; announced: boolean }>();
  private nextId = 0;
  private sessionId = '';
  private closed = false;
  private readonly ready: Promise<void>;
  private permissionMode: string | undefined;
  private models: ModelInfo[] = [];
  private commands: CommandInfo[] = [];
  private reply = '';
  private replyCount = 0;
  private history: SessionHistoryEntry[] | undefined;

  constructor(
    executablePath: string,
    private readonly options: StartSessionOptions,
  ) {
    this.permissionMode = options.permissionMode;
    if (this.permissionMode && !OPENCODE_MODES.some((mode) => mode.id === this.permissionMode)) {
      throw new Error('Unknown OpenCode permission mode.');
    }
    const shell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(executablePath);
    this.child = spawn(shell ? `"${executablePath}"` : executablePath, ['acp'], {
      cwd: options.cwd,
      windowsHide: true,
      shell,
      stdio: 'pipe',
    });
    this.child.stderr.resume();
    this.child.stdin.on('error', () => this.fail('OpenCode input stream failed.'));
    createInterface({ input: this.child.stdout }).on('line', (line) => this.onLine(line));
    this.child.on('error', () => this.fail('Could not start OpenCode.'));
    this.child.on('exit', () => this.fail('OpenCode exited.'));
    this.ready = this.initialize();
    void this.ready.catch((error: unknown) =>
      this.fail(error instanceof Error ? error.message : 'OpenCode initialization failed.'),
    );
  }

  events(): AsyncIterable<SessionEvent> {
    return this.out;
  }

  send(prompt: string, images: ImageAttachment[] = []): void {
    void this.ready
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
        this.out.push({ type: 'error', message: 'Could not run the OpenCode turn.' });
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

  async setPermissionMode(modeId: string): Promise<void> {
    if (!OPENCODE_MODES.some((mode) => mode.id === modeId))
      throw new Error('Unknown OpenCode permission mode.');
    await this.setOption('mode', modeId);
    this.permissionMode = modeId;
  }

  /** `opencode acp` has no reasoning-effort option. */
  setEffort(): Promise<void> {
    return Promise.reject(new Error('OpenCode does not offer an effort setting.'));
  }

  async listModels(): Promise<ModelInfo[]> {
    await this.ready;
    return this.models;
  }

  async listCommands(): Promise<CommandInfo[]> {
    await this.ready;
    return this.commands;
  }

  /** `opencode acp` reports context use but no plan quota windows. */
  getUsage(): Promise<UsageInfo | null> {
    return Promise.resolve(null);
  }

  setModel(modelId: string): Promise<void> {
    return this.setOption('model', modelId);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.killProcess();
    this.finish();
  }

  /** A `.cmd` shim runs the CLI as a grandchild, so the whole tree has to go. */
  private killProcess(): void {
    const pid = this.child.pid;
    if (process.platform === 'win32' && pid !== undefined) {
      spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    }
    this.child.kill();
  }

  private async setOption(configId: string, value: string): Promise<void> {
    await this.ready;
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
    const result = await this.request(resuming ? 'session/load' : 'session/new', {
      ...(resuming && { sessionId: resuming }),
      cwd: this.options.cwd,
      mcpServers: acpMcpServers(this.options.mcpServers),
    });
    this.sessionId = resuming ?? text(result.sessionId);
    if (!this.sessionId) throw new Error('OpenCode did not return a session id.');
    const configOptions = Array.isArray(result.configOptions) ? result.configOptions : [];
    this.readModels(configOptions);
    const current = text(
      configOptions.map(object).find((option) => option.id === 'mode')?.currentValue,
    );
    if (this.permissionMode && this.permissionMode !== current) {
      await this.request('session/set_config_option', {
        sessionId: this.sessionId,
        configId: 'mode',
        value: this.permissionMode,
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

  private readModels(configOptions: unknown[]): void {
    const model = configOptions.map(object).find((option) => option.id === 'model');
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
          Object.assign(new Error('OpenCode request failed.'), {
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
        const requestId = `oc-form-${String(msg.id)}`;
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
    const requestId = `oc-${String(rpcId)}`;
    this.approvals.set(requestId, { rpcId, options });
    this.flushReply();
    const callId = text(call.toolCallId);
    const name = text(call.name) || this.calls.get(callId)?.name || text(call.kind) || 'tool';
    const { name: toolName, input } = toolView(name, object(call.rawInput));
    this.out.push({
      type: 'permission_request',
      request: {
        id: requestId,
        toolName,
        input,
        ...(callId && { toolCallId: callId }),
        ...(typeof call.title === 'string' && { title: call.title }),
        canAlwaysAllow: options.some((option) => option.kind === 'allow_always'),
      },
    });
    const known = this.calls.get(callId);
    if (known) known.announced = true;
  }

  /** Shows a tool call once its arguments are known: the first announcement carries none. */
  private announce(id: string, update: JsonObject): void {
    const call = this.calls.get(id);
    if (!call || call.announced) return;
    const input = object(update.rawInput);
    if (Object.keys(input).length === 0 && text(update.status) !== 'completed') return;
    call.announced = true;
    const view = toolView(call.name, input);
    this.out.push({ type: 'tool_call', id, name: view.name, input: view.input });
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
      const id = text(update.toolCallId);
      this.calls.set(id, {
        name: text(update.name) || text(update.kind) || 'tool',
        announced: false,
      });
      this.announce(id, update);
    } else if (kind === 'tool_call_update') {
      const id = text(update.toolCallId);
      this.announce(id, update);
      const status = text(update.status);
      if (status === 'completed' || status === 'failed') {
        this.out.push({
          type: 'tool_result',
          toolCallId: id,
          output: toolOutput(update),
          isError: toolFailed(update),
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
      if (last?.role === 'user' && last.id.startsWith('oc-replay-text'))
        (last.images ??= []).push(image);
      else
        history.push({
          id: `oc-replay-text-${history.length}`,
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
      if (last && last.role === role && last.id.startsWith('oc-replay-text')) {
        (last as { text: string }).text += chunk;
      } else history.push({ id: `oc-replay-text-${history.length}`, role, text: chunk });
    } else if (kind === 'tool_call') {
      const id = text(update.toolCallId);
      const name = text(update.name) || text(update.kind) || 'tool';
      this.calls.set(id, { name, announced: true });
      const view = toolView(name, object(update.rawInput));
      history.push({ id, role: 'tool', name: view.name, input: view.input });
    } else if (kind === 'tool_call_update') {
      const id = text(update.toolCallId);
      const entry = history.find((e) => e.role === 'tool' && e.id === id);
      if (!entry || entry.role !== 'tool') return;
      const input = object(update.rawInput);
      if (Object.keys(input).length > 0) {
        const view = toolView(this.calls.get(id)?.name ?? entry.name, input);
        entry.name = view.name;
        entry.input = view.input;
      }
      const status = text(update.status);
      if (status === 'completed' || status === 'failed') {
        entry.output = toolOutput(update);
        entry.isError = toolFailed(update);
      }
    }
  }

  /** Emits the streamed assistant text as one finished message. */
  private flushReply(): void {
    if (!this.reply) return;
    this.out.push({ type: 'message', id: `oc-msg-${++this.replyCount}`, text: this.reply });
    this.reply = '';
  }

  private fail(message: string): void {
    if (this.closed) return;
    this.out.push({ type: 'error', message });
    this.closed = true;
    this.killProcess();
    this.finish();
  }

  private finish(): void {
    for (const pending of this.pending.values()) pending.reject(new Error('Session closed.'));
    this.pending.clear();
    this.approvals.clear();
    this.out.close();
  }
}
