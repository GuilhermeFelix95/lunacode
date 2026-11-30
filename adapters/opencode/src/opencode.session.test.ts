import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock('node:child_process', () => ({ spawn }));
import { OpenCodeSession } from './opencode.session';

describe('OpenCodeSession', () => {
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
    configOptions: [
      { id: 'mode', currentValue: 'build' },
      { id: 'model', options: [{ value: 'anthropic/sonnet', name: 'Sonnet' }] },
    ],
  };

  async function start(options = {}) {
    const session = new OpenCodeSession('opencode', { cwd: '.', ...options });
    const events = session.events()[Symbol.asyncIterator]();
    expect(spawn).toHaveBeenCalledWith('opencode', ['acp'], expect.objectContaining({ cwd: '.' }));
    expect(sent[0]?.method).toBe('initialize');
    emit({ id: 1, result: {} });
    await tick();
    return { session, events };
  }

  it('shows structured ACP questions and returns the selected value', async () => {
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
          properties: {
            pm: {
              type: 'string',
              title: 'Package manager',
              oneOf: [{ const: 'pnpm', title: 'PNPM' }],
            },
          },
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
      answerLists: { 'Package manager (pm)': ['PNPM'] },
    });
    expect(sent.at(-1)).toMatchObject({
      id: 'form',
      result: { action: 'accept', content: { pm: 'pnpm' } },
    });
    session.close();
  });

  it('passes attached images to ACP', async () => {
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

  it('starts a session, streams a turn and relays the approval decision', async () => {
    const { session, events } = await start();
    expect(sent[1]?.method).toBe('session/new');
    emit({ id: 2, result: NEW });
    expect((await events.next()).value).toEqual({
      type: 'session_started',
      sessionId: 's1',
      permissionMode: 'build',
    });
    expect(await session.listModels()).toEqual([{ id: 'anthropic/sonnet', label: 'Sonnet' }]);

    session.send('hello');
    await tick();
    expect(sent[2]).toMatchObject({
      method: 'session/prompt',
      params: { sessionId: 's1', prompt: [{ type: 'text', text: 'hello' }] },
    });
    update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Hi' } });
    expect((await events.next()).value).toEqual({ type: 'text_delta', text: 'Hi' });

    // The first announcement has no arguments; the call is shown once they arrive.
    update({ sessionUpdate: 'tool_call', toolCallId: 't1', name: 'write', rawInput: {} });
    expect((await events.next()).value).toEqual({
      type: 'message',
      id: 'oc-msg-1',
      text: 'Hi',
    });
    update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 't1',
      status: 'in_progress',
      rawInput: { path: 'a.txt', content: 'x' },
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
        toolCall: { toolCallId: 't2', name: 'shell', title: 'ls', rawInput: { command: 'ls' } },
        options: [
          { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
          { optionId: 'deny', name: 'Deny', kind: 'reject_once' },
        ],
      },
    });
    expect((await events.next()).value).toMatchObject({
      type: 'permission_request',
      request: {
        id: 'oc-7',
        toolName: 'shell',
        toolCallId: 't2',
        title: 'ls',
        canAlwaysAllow: false,
      },
    });
    session.respondToPermission('oc-7', { behavior: 'deny' });
    await tick();
    expect(sent.at(-1)).toMatchObject({
      id: '7',
      result: { outcome: { outcome: 'selected', optionId: 'deny' } },
    });

    update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 't1',
      status: 'completed',
      content: [{ type: 'content', content: { type: 'text', text: 'ok' } }],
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

  it('maps edit to the diff shape and flags a non-zero exit as an error', async () => {
    const { events } = await start();
    emit({ id: 2, result: NEW });
    await events.next();
    update({
      sessionUpdate: 'tool_call',
      toolCallId: 'e1',
      name: 'edit',
      rawInput: { path: 'a.ts', oldString: 'a', newString: 'b' },
    });
    expect((await events.next()).value).toEqual({
      type: 'tool_call',
      id: 'e1',
      name: 'Edit',
      input: { file_path: 'a.ts', old_string: 'a', new_string: 'b' },
    });
    update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'e1',
      status: 'completed',
      rawOutput: { output: 'boom', metadata: { exit: 1 } },
    });
    expect((await events.next()).value).toMatchObject({ type: 'tool_result', isError: true });
  });

  it('applies the requested mode after the session exists and rejects unknown ones', async () => {
    const { session } = await start({ permissionMode: 'plan' });
    emit({ id: 2, result: NEW });
    await tick();
    expect(sent[2]).toMatchObject({
      method: 'session/set_config_option',
      params: { sessionId: 's1', configId: 'mode', value: 'plan' },
    });
    emit({ id: 3, result: {} });
    await tick();
    const change = session.setPermissionMode('build');
    await tick();
    expect(sent.at(-1)).toMatchObject({ params: { configId: 'mode', value: 'build' } });
    emit({ id: 4, result: {} });
    await change;
    await expect(session.setPermissionMode('yolo')).rejects.toThrow('Unknown');
    expect(() => new OpenCodeSession('opencode', { cwd: '.', permissionMode: 'nope' })).toThrow(
      'Unknown',
    );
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
        toolCall: { toolCallId: 't', name: 'shell' },
        options: [
          { optionId: 'once', kind: 'allow_once' },
          { optionId: 'always', kind: 'allow_always' },
        ],
      },
    });
    expect((await events.next()).value).toMatchObject({
      request: { canAlwaysAllow: true },
    });
    session.respondToPermission('oc-p', { behavior: 'allow', alwaysAllow: true });
    await tick();
    expect(sent.at(-1)).toMatchObject({ result: { outcome: { optionId: 'always' } } });
  });

  it('changes model, has no effort and reports context use', async () => {
    const { session, events } = await start();
    emit({ id: 2, result: NEW });
    await events.next();
    const model = session.setModel('anthropic/sonnet');
    await tick();
    expect(sent.at(-1)).toMatchObject({
      method: 'session/set_config_option',
      params: { configId: 'model', value: 'anthropic/sonnet' },
    });
    emit({ id: 3, result: {} });
    await model;
    await expect(session.setEffort()).rejects.toThrow('effort');
    update({ sessionUpdate: 'usage_update', used: 100, size: 1000 });
    expect((await events.next()).value).toEqual({
      type: 'context_usage',
      usedTokens: 100,
      maxTokens: 1000,
    });
    update({
      sessionUpdate: 'available_commands_update',
      availableCommands: [{ name: 'init', description: 'Create AGENTS.md' }],
    });
    expect(await session.listCommands()).toEqual([
      { name: 'init', insert: '/init ', description: 'Create AGENTS.md', origin: 'cli' },
    ]);
    expect(await session.getUsage()).toBeNull();
  });

  it('loads a native session and turns the replay into history', async () => {
    const { events } = await start({ resumeSessionId: 's1' });
    expect(sent[1]).toMatchObject({ method: 'session/load', params: { sessionId: 's1' } });
    update({ sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'make a file' } });
    update({ sessionUpdate: 'tool_call', toolCallId: 't1', name: 'shell', rawInput: {} });
    update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 't1',
      status: 'failed',
      rawInput: { command: 'ls' },
      rawOutput: 'bad',
    });
    update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'done' } });
    emit({ id: 2, result: {} });
    expect((await events.next()).value).toMatchObject({ type: 'session_started', sessionId: 's1' });
    expect((await events.next()).value).toEqual({
      type: 'history',
      messages: [
        { id: 'oc-replay-text-0', role: 'user', text: 'make a file' },
        {
          id: 't1',
          role: 'tool',
          name: 'shell',
          input: { command: 'ls' },
          output: 'bad',
          isError: true,
        },
        { id: 'oc-replay-text-2', role: 'assistant', text: 'done' },
      ],
    });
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
