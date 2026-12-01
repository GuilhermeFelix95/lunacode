import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock('node:child_process', () => ({ spawn }));
import { AntigravitySession } from './antigravity.session';

describe('AntigravitySession', () => {
  let child: EventEmitter & {
    stdin: PassThrough;
    stdout: PassThrough;
    stderr: PassThrough;
    kill: ReturnType<typeof vi.fn>;
  };
  let sent: Array<Record<string, unknown>>;

  beforeEach(() => {
    child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn(),
    });
    sent = [];
    child.stdin.on('data', (data: Buffer) =>
      sent.push(JSON.parse(data.toString()) as Record<string, unknown>),
    );
    spawn.mockReturnValue(child);
  });

  const emit = (value: unknown): void => {
    child.stdout.write(`${JSON.stringify(value)}\n`);
  };
  const update = (value: Record<string, unknown>): void =>
    emit({ method: 'session/update', params: { sessionId: 's1', update: value } });
  const tick = async (): Promise<void> => {
    await new Promise((resolve) => setImmediate(resolve));
  };
  const NEW = {
    sessionId: 's1',
    modes: { currentModeId: 'default' },
    configOptions: [{ id: 'model', options: [{ value: 'gemini-4-neon', name: 'Gemini 4 Neon' }] }],
  };

  async function start(options = {}) {
    const session = new AntigravitySession('agy', { cwd: '.', ...options });
    const events = session.events()[Symbol.asyncIterator]();
    expect(spawn).toHaveBeenCalledWith('agy', ['acp'], expect.objectContaining({ cwd: '.' }));
    expect(sent[0]?.method).toBe('initialize');
    emit({ id: 1, result: {} });
    await tick();
    return { session, events };
  }

  it('sends image attachments as ACP content', async () => {
    const { session, events } = await start();
    emit({ id: 2, result: NEW });
    await events.next();
    session.send('Look', [{ mimeType: 'image/png', data: 'YWJj' }]);
    await tick();
    expect(sent.at(-1)).toMatchObject({
      method: 'session/prompt',
      params: {
        prompt: [
          { type: 'text', text: 'Look' },
          { type: 'image', mimeType: 'image/png', data: 'YWJj' },
        ],
      },
    });
    session.close();
  });

  it('relays an ACP form through the question selector', async () => {
    const { session, events } = await start();
    emit({ id: 2, result: NEW });
    await events.next();
    emit({
      id: 'form',
      method: 'elicitation/create',
      params: {
        sessionId: 's1',
        mode: 'form',
        requestedSchema: {
          type: 'object',
          properties: { style: { type: 'string', enum: ['blue', 'red'] } },
        },
      },
    });
    const event = (await events.next()).value;
    expect(event).toMatchObject({
      type: 'permission_request',
      request: { toolName: 'AskUserQuestion' },
    });
    if (event?.type !== 'permission_request') throw new Error('Expected question');
    session.respondToPermission(event.request.id, {
      behavior: 'allow',
      answerLists: { 'style (style)': ['red'] },
    });
    expect(sent.at(-1)).toMatchObject({
      id: 'form',
      result: { action: 'accept', content: { style: 'red' } },
    });
    session.close();
  });

  it('starts a session, streams a turn and relays the approval decision', async () => {
    const { session, events } = await start();
    expect(sent[1]?.method).toBe('session/new');
    emit({ id: 2, result: NEW });
    expect((await events.next()).value).toEqual({
      type: 'session_started',
      sessionId: 's1',
      permissionMode: 'default',
    });
    expect(await session.listModels()).toEqual([{ id: 'gemini-4-neon', label: 'Gemini 4 Neon' }]);

    session.send('hello');
    await tick();
    expect(sent[2]).toMatchObject({
      method: 'session/prompt',
      params: { sessionId: 's1', prompt: [{ type: 'text', text: 'hello' }] },
    });
    update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Hi' } });
    expect((await events.next()).value).toEqual({ type: 'text_delta', text: 'Hi' });
    update({
      sessionUpdate: 'tool_call',
      toolCallId: 't1',
      name: 'write_file',
      kind: 'edit',
      rawInput: { Path: 'a.txt', Content: 'x' },
    });
    expect((await events.next()).value).toEqual({
      type: 'message',
      id: 'agy-msg-1',
      text: 'Hi',
    });
    expect((await events.next()).value).toEqual({
      type: 'tool_call',
      id: 't1',
      name: 'Write',
      input: { file_path: 'a.txt', content: 'x' },
    });

    emit({
      id: '7',
      method: 'session/request_permission',
      params: {
        sessionId: 's1',
        toolCall: {
          toolCallId: 't2',
          name: 'run_command',
          title: 'ls',
          rawInput: { CommandLine: 'ls' },
        },
        options: [
          { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
          { optionId: 'deny', name: 'Deny', kind: 'reject_once' },
        ],
      },
    });
    expect((await events.next()).value).toMatchObject({
      type: 'permission_request',
      request: {
        id: 'agy-7',
        toolName: 'run_command',
        toolCallId: 't2',
        title: 'ls',
        canAlwaysAllow: false,
      },
    });
    session.respondToPermission('agy-7', { behavior: 'deny' });
    await tick();
    expect(sent.at(-1)).toMatchObject({
      id: '7',
      result: { outcome: { outcome: 'selected', optionId: 'deny' } },
    });

    update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 't1',
      status: 'completed',
      rawOutput: { output: 'ok' },
    });
    expect((await events.next()).value).toEqual({
      type: 'tool_result',
      toolCallId: 't1',
      output: 'ok',
      isError: false,
    });
    emit({ id: 3, result: { stopReason: 'end_turn' } });
    expect((await events.next()).value).toEqual({ type: 'turn_completed', isError: false });
  });

  it('applies the requested permission mode after the session exists', async () => {
    const { session } = await start({ permissionMode: 'plan' });
    emit({ id: 2, result: NEW });
    await tick();
    expect(sent[2]).toMatchObject({
      method: 'session/set_mode',
      params: { sessionId: 's1', modeId: 'plan' },
    });
    emit({ id: 3, result: {} });
    await tick();
    const change = session.setPermissionMode('accept-edits');
    await tick();
    expect(sent.at(-1)).toMatchObject({
      method: 'session/set_mode',
      params: { modeId: 'accept-edits' },
    });
    emit({ id: 4, result: {} });
    await change;
    await expect(session.setPermissionMode('dangerously-skip')).rejects.toThrow('Unknown');
  });

  it('prefers the always-allow option when asked and offered', async () => {
    const { session, events } = await start();
    emit({ id: 2, result: NEW });
    await events.next();
    emit({
      id: 'p',
      method: 'session/request_permission',
      params: {
        sessionId: 's1',
        toolCall: { toolCallId: 't', name: 'run_command' },
        options: [
          { optionId: 'once', kind: 'allow_once' },
          { optionId: 'always', kind: 'allow_always' },
        ],
      },
    });
    expect((await events.next()).value).toMatchObject({
      request: { canAlwaysAllow: true },
    });
    session.respondToPermission('agy-p', { behavior: 'allow', alwaysAllow: true });
    await tick();
    expect(sent.at(-1)).toMatchObject({ result: { outcome: { optionId: 'always' } } });
  });

  it('changes model and effort through config options and reports context use', async () => {
    const { session, events } = await start();
    emit({ id: 2, result: NEW });
    await events.next();
    const model = session.setModel('gemini-4-neon');
    await tick();
    expect(sent.at(-1)).toMatchObject({
      method: 'session/set_config_option',
      params: { configId: 'model', value: 'gemini-4-neon' },
    });
    emit({ id: 3, result: {} });
    await model;
    const effort = session.setEffort('low');
    await tick();
    expect(sent.at(-1)).toMatchObject({ params: { configId: 'thought_level', value: 'low' } });
    emit({ id: 4, result: {} });
    await effort;
    await expect(session.setEffort('max')).rejects.toThrow('Unknown');
    update({ sessionUpdate: 'usage_update', used: 100, size: 1000 });
    expect((await events.next()).value).toEqual({
      type: 'context_usage',
      usedTokens: 100,
      maxTokens: 1000,
    });
    update({
      sessionUpdate: 'available_commands_update',
      availableCommands: [{ name: 'plan', description: 'Plan first' }],
    });
    expect(await session.listCommands()).toEqual([
      { name: 'plan', insert: '/plan ', description: 'Plan first', origin: 'cli' },
    ]);
  });

  it('loads a native session and turns the replay into history', async () => {
    const { events } = await start({ resumeSessionId: 's1' });
    expect(sent[1]).toMatchObject({ method: 'session/load', params: { sessionId: 's1' } });
    update({ sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'make a file' } });
    update({
      sessionUpdate: 'tool_call',
      toolCallId: 't1',
      name: 'run_command',
      rawInput: { CommandLine: 'ls' },
    });
    update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 't1',
      status: 'failed',
      rawOutput: 'bad',
    });
    update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'done' } });
    emit({ id: 2, result: { modes: { currentModeId: 'default' } } });
    expect((await events.next()).value).toMatchObject({ type: 'session_started', sessionId: 's1' });
    expect((await events.next()).value).toEqual({
      type: 'history',
      messages: [
        { id: 'agy-replay-text-0', role: 'user', text: 'make a file' },
        {
          id: 't1',
          role: 'tool',
          name: 'run_command',
          input: { CommandLine: 'ls' },
          output: 'bad',
          isError: true,
        },
        { id: 'agy-replay-text-2', role: 'assistant', text: 'done' },
      ],
    });
  });

  it('reports a missing login and rejects unknown starting modes', async () => {
    const { events } = await start();
    emit({ id: 2, error: { code: -32000, message: 'Authentication required' } });
    expect((await events.next()).value).toEqual({
      type: 'error',
      message: 'Antigravity is not logged in. Run `agy` in a terminal to sign in.',
    });
    expect(() => new AntigravitySession('agy', { cwd: '.', permissionMode: 'nope' })).toThrow(
      'Unknown',
    );
  });

  it('relaunches with the skip flag for Allow all and reloads the session silently', async () => {
    const { session, events } = await start();
    emit({ id: 2, result: NEW });
    await events.next();
    const first = child;
    const change = session.setPermissionMode('bypass');
    await tick();
    expect(first.kill).toHaveBeenCalled();
    expect(spawn).toHaveBeenLastCalledWith(
      'agy',
      ['acp', '--dangerously-skip-permissions'],
      expect.objectContaining({ cwd: '.' }),
    );
    expect(sent.at(-1)?.method).toBe('initialize');
    emit({ id: 3, result: {} });
    await tick();
    expect(sent.at(-1)).toMatchObject({ method: 'session/load', params: { sessionId: 's1' } });
    update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'old' } });
    emit({ id: 4, result: {} });
    await change;
    const second = session.setPermissionMode('plan');
    await tick();
    expect(spawn).toHaveBeenLastCalledWith('agy', ['acp'], expect.anything());
    emit({ id: 5, result: {} });
    await tick();
    emit({ id: 6, result: {} });
    await tick();
    emit({ id: 7, result: {} });
    await second;
  });

  it('preserves mcpServers, model and effort across bypass restart', async () => {
    const { session, events } = await start({
      mcpServers: [
        { name: 'visuals', transport: 'http', url: 'http://127.0.0.1:4000/mcp', headers: {} },
      ],
    });
    emit({ id: 2, result: NEW });
    await events.next();
    const m = session.setModel('gemini-4-neon');
    await tick();
    emit({ id: 3, result: {} });
    await m;
    const e = session.setEffort('high');
    await tick();
    emit({ id: 4, result: {} });
    await e;

    const change = session.setPermissionMode('bypass');
    await tick();
    emit({ id: 5, result: {} }); // initialize
    await tick();
    expect(sent.at(-1)).toMatchObject({
      method: 'session/load',
      params: {
        sessionId: 's1',
        mcpServers: [
          { name: 'visuals', type: 'http', url: 'http://127.0.0.1:4000/mcp', headers: [] },
        ],
      },
    });
    emit({ id: 6, result: {} }); // session/load
    await tick();
    expect(sent.at(-1)).toMatchObject({
      method: 'session/set_config_option',
      params: { configId: 'model', value: 'gemini-4-neon' },
    });
    emit({ id: 7, result: {} });
    await tick();
    expect(sent.at(-1)).toMatchObject({
      method: 'session/set_config_option',
      params: { configId: 'thought_level', value: 'high' },
    });
    emit({ id: 8, result: {} });
    await change;
  });

  it('cancels the turn and kills the process on close', async () => {
    const { session, events } = await start();
    emit({ id: 2, result: NEW });
    await events.next();
    await session.interrupt();
    await tick();
    expect(sent.at(-1)).toMatchObject({ method: 'session/cancel', params: { sessionId: 's1' } });
    session.close();
    expect(child.kill).toHaveBeenCalled();
  });
});
