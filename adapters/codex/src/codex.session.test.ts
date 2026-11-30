import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock('node:child_process', () => ({ spawn }));
import { CodexSession } from './codex.session';

describe('CodexSession', () => {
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

  const emit = (child: { stdout: PassThrough }, value: unknown): void => {
    child.stdout.write(`${JSON.stringify(value)}\n`);
  };
  const tick = async (): Promise<void> => {
    await new Promise((resolve) => setImmediate(resolve));
  };

  it('forwards asynchronous structured questions from completed agent messages', async () => {
    const session = new CodexSession('codex', { cwd: '.' });
    const events = session.events()[Symbol.asyncIterator]();
    emit(child, { id: 1, result: {} });
    await tick();
    emit(child, { id: 2, result: { thread: { id: 'thread-1' } } });
    await events.next();
    emit(child, {
      method: 'item/completed',
      params: {
        threadId: 'thread-1',
        item: {
          id: 'ask-1',
          type: 'agentMessage',
          delivery: 'async',
          text: 'Pick one',
          questions: [{ title: 'Which?', options: ['A', 'B'] }],
        },
      },
    });
    expect((await events.next()).value).toEqual({
      type: 'message',
      id: 'ask-1',
      text: 'Pick one',
      questions: [{ title: 'Which?', options: ['A', 'B'] }],
    });
    session.close();
  });

  it('sends image attachments as image inputs', async () => {
    const session = new CodexSession('codex', { cwd: '.' });
    const events = session.events()[Symbol.asyncIterator]();
    emit(child, { id: 1, result: {} });
    await tick();
    emit(child, { id: 2, result: { thread: { id: 'thread-1' }, approvalPolicy: 'on-request' } });
    await events.next();
    session.send('Look', [{ mimeType: 'image/png', data: 'YWJj' }]);
    await tick();
    expect(sent.at(-1)).toMatchObject({
      method: 'turn/start',
      params: {
        input: [
          { type: 'text', text: 'Look' },
          { type: 'image', url: 'data:image/png;base64,YWJj' },
        ],
      },
    });
    session.close();
  });

  it('hands MCP servers to the thread as config overrides', () => {
    new CodexSession('codex', {
      cwd: '.',
      mcpServers: [
        {
          name: 'luna-app-browser',
          url: 'http://127.0.0.1:1/mcp',
          headers: { Authorization: 'Bearer t' },
        },
      ],
    });
    expect(sent[0]?.method).toBe('initialize');
    emit(child, { id: 1, result: {} });
    return tick().then(() => {
      expect(sent[2]?.params).toMatchObject({
        config: {
          mcp_servers: {
            luna_app_browser: {
              url: 'http://127.0.0.1:1/mcp',
              http_headers: { Authorization: 'Bearer t' },
            },
          },
        },
      });
    });
  });

  it('relays structured questions and returns answers keyed by question id', async () => {
    const session = new CodexSession('codex', { cwd: '.' });
    const events = session.events()[Symbol.asyncIterator]();
    emit(child, { id: 1, result: {} });
    await tick();
    emit(child, { id: 2, result: { thread: { id: 'thread-1' }, approvalPolicy: 'on-request' } });
    await events.next();
    emit(child, {
      id: 'question-1',
      method: 'item/tool/requestUserInput',
      params: {
        threadId: 'thread-1',
        questions: [
          { id: 'style', question: 'Which style?', options: [{ label: 'Blue', description: '' }] },
        ],
      },
    });
    const event = (await events.next()).value;
    expect(event).toMatchObject({
      type: 'permission_request',
      request: {
        toolName: 'AskUserQuestion',
        input: { questions: [{ question: 'Which style?' }] },
      },
    });
    if (event?.type !== 'permission_request') throw new Error('Expected question');
    session.respondToPermission(event.request.id, {
      behavior: 'allow',
      answers: { 'Which style?': 'Blue' },
    });
    expect(sent.at(-1)).toEqual({
      id: 'question-1',
      result: { answers: { style: { answers: ['Blue'] } } },
    });
    session.close();
  });

  it('starts a thread, streams a turn, and relays approval decisions', async () => {
    const session = new CodexSession('codex', { cwd: '.' });
    const events = session.events()[Symbol.asyncIterator]();
    expect(sent[0]?.method).toBe('initialize');
    emit(child, { id: 1, result: {} });
    await tick();
    expect(sent[1]?.method).toBe('initialized');
    expect(sent[2]?.method).toBe('thread/start');
    emit(child, { id: 2, result: { thread: { id: 'thread-1' }, approvalPolicy: 'on-request' } });
    expect((await events.next()).value).toMatchObject({
      type: 'session_started',
      sessionId: 'thread-1',
    });
    session.send('hello');
    await tick();
    expect(sent[3]).toMatchObject({
      method: 'turn/start',
      params: { threadId: 'thread-1', input: [{ type: 'text', text: 'hello' }] },
    });
    emit(child, { id: 3, result: { turn: { id: 'turn-1' } } });
    emit(child, {
      method: 'item/agentMessage/delta',
      params: { threadId: 'thread-1', delta: 'Hi' },
    });
    expect((await events.next()).value).toEqual({ type: 'text_delta', text: 'Hi' });
    emit(child, {
      method: 'thread/tokenUsage/updated',
      params: {
        threadId: 'thread-1',
        tokenUsage: { last: { totalTokens: 1200 }, modelContextWindow: 200000 },
      },
    });
    expect((await events.next()).value).toEqual({
      type: 'context_usage',
      usedTokens: 1200,
      maxTokens: 200000,
    });
    emit(child, {
      id: 'approval-1',
      method: 'item/commandExecution/requestApproval',
      params: { threadId: 'thread-1', itemId: 'item-1', command: 'git status' },
    });
    const approval = (await events.next()).value;
    expect(approval).toMatchObject({
      type: 'permission_request',
      request: { toolCallId: 'item-1', canAlwaysAllow: false },
    });
    if (approval?.type !== 'permission_request') throw new Error('Expected approval');
    session.respondToPermission(approval.request.id, { behavior: 'deny' });
    expect(sent.at(-1)).toEqual({ id: 'approval-1', result: { decision: 'decline' } });
    emit(child, {
      id: 'mcp-1',
      method: 'mcpServer/elicitation/request',
      params: { threadId: 'thread-1', serverName: 'luna_app_browser', message: 'Allow?' },
    });
    const mcp = (await events.next()).value;
    expect(mcp).toMatchObject({
      type: 'permission_request',
      request: { toolName: 'mcp:luna_app_browser' },
    });
    if (mcp?.type !== 'permission_request') throw new Error('Expected approval');
    session.respondToPermission(mcp.request.id, { behavior: 'allow' });
    expect(sent.at(-1)).toEqual({ id: 'mcp-1', result: { action: 'accept', content: null } });
    emit(child, {
      method: 'turn/completed',
      params: { threadId: 'thread-1', turn: { status: 'completed' } },
    });
    expect((await events.next()).value).toEqual({ type: 'turn_completed', isError: false });
    await expect(session.setPermissionMode('never')).resolves.toBeUndefined();
    await expect(session.setPermissionMode('invented')).rejects.toThrow();
    session.send('next');
    await tick();
    expect(sent.at(-1)).toMatchObject({
      method: 'turn/start',
      params: { approvalPolicy: 'never', sandboxPolicy: { type: 'dangerFullAccess' } },
    });
    await expect(session.setEffort('high')).resolves.toBeUndefined();
    await expect(session.setEffort('turbo')).rejects.toThrow();
    session.send('third');
    await tick();
    expect(sent.at(-1)).toMatchObject({ method: 'turn/start', params: { effort: 'high' } });
    await session.setModel('gpt-x');
    session.send('fourth');
    await tick();
    expect(sent.at(-1)).toMatchObject({ method: 'turn/start', params: { model: 'gpt-x' } });
    session.close();
    expect(child.kill).toHaveBeenCalled();
  });

  it('lists models with the reasoning efforts each one supports', async () => {
    const session = new CodexSession('codex', { cwd: '.' });
    const events = session.events()[Symbol.asyncIterator]();
    emit(child, { id: 1, result: {} });
    await tick();
    emit(child, { id: 2, result: { thread: { id: 'thread-1' }, approvalPolicy: 'on-request' } });
    await events.next();
    const listed = session.listModels();
    await tick();
    expect(sent.at(-1)).toMatchObject({ method: 'model/list' });
    emit(child, {
      id: sent.at(-1)?.id,
      result: {
        data: [
          {
            model: 'gpt-x',
            displayName: 'GPT X',
            supportedReasoningEfforts: [
              { reasoningEffort: 'low', description: '' },
              { reasoningEffort: 'high', description: '' },
            ],
          },
        ],
      },
    });
    await expect(listed).resolves.toEqual([
      { id: 'gpt-x', label: 'GPT X', supportedEfforts: ['low', 'high'] },
    ]);
    session.close();
  });

  it('lists enabled skills, invoked with a dollar prefix', async () => {
    const session = new CodexSession('codex', { cwd: '.' });
    const events = session.events()[Symbol.asyncIterator]();
    emit(child, { id: 1, result: {} });
    await tick();
    emit(child, { id: 2, result: { thread: { id: 'thread-1' }, approvalPolicy: 'on-request' } });
    await events.next();
    const listed = session.listCommands();
    await tick();
    expect(sent.at(-1)).toMatchObject({ method: 'skills/list' });
    emit(child, {
      id: sent.at(-1)?.id,
      result: {
        data: [
          {
            cwd: '.',
            skills: [
              { name: 'creator', description: 'Long', shortDescription: 'Short', enabled: true },
              { name: 'off', description: 'x', enabled: false },
              { name: 'plug', description: 'P', enabled: true, pluginId: 'p1' },
            ],
          },
        ],
      },
    });
    await expect(listed).resolves.toEqual([
      { name: 'creator', insert: '$creator ', description: 'Short', origin: 'skill' },
      { name: 'plug', insert: '$plug ', description: 'P', origin: 'plugin' },
    ]);
    session.close();
  });

  it('maps the account rate limits to usage windows', async () => {
    const session = new CodexSession('codex', { cwd: '.' });
    const events = session.events()[Symbol.asyncIterator]();
    emit(child, { id: 1, result: {} });
    await tick();
    emit(child, { id: 2, result: { thread: { id: 'thread-1' }, approvalPolicy: 'on-request' } });
    await events.next();
    const usage = session.getUsage();
    await tick();
    expect(sent.at(-1)).toMatchObject({ method: 'account/rateLimits/read' });
    emit(child, {
      id: sent.at(-1)?.id,
      result: {
        rateLimits: {
          primary: { usedPercent: 30, windowDurationMins: 300, resetsAt: 1000 },
          secondary: { usedPercent: 5, windowDurationMins: 10080, resetsAt: null },
        },
      },
    });
    await expect(usage).resolves.toEqual({
      windows: [
        { id: 'five_hour', usedPercent: 30, resetsAt: 1_000_000 },
        { id: 'weekly', usedPercent: 5, resetsAt: null },
      ],
    });
    session.close();
  });

  it('restores paginated native history when resuming without starting a turn', async () => {
    const session = new CodexSession('codex', { cwd: '.', resumeSessionId: 'thread-1' });
    const events = session.events()[Symbol.asyncIterator]();
    emit(child, { id: 1, result: {} });
    await tick();
    emit(child, { id: 2, result: { thread: { id: 'thread-1' }, approvalPolicy: 'on-request' } });
    expect((await events.next()).value).toMatchObject({ type: 'session_started' });
    await tick();
    expect(sent[3]).toMatchObject({
      method: 'thread/turns/list',
      params: { threadId: 'thread-1', limit: 50, sortDirection: 'asc', itemsView: 'full' },
    });
    emit(child, {
      id: 3,
      result: {
        data: [
          {
            items: [
              {
                id: 'u1',
                type: 'userMessage',
                content: [
                  { type: 'text', text: 'Question' },
                  { type: 'image', url: 'data:image/png;base64,YWJj' },
                ],
              },
              {
                id: 'tool1',
                type: 'commandExecution',
                command: 'git status',
                status: 'completed',
                aggregatedOutput: 'working tree clean',
              },
              {
                id: 'tool2',
                type: 'fileChange',
                changes: [{ path: 'src/app.ts', kind: 'update' }],
                status: 'failed',
                aggregatedOutput: 'File change failed',
              },
              { id: 'a1', type: 'agentMessage', text: 'Answer' },
            ],
          },
        ],
        nextCursor: 'older',
      },
    });
    await tick();
    expect(sent[4]).toMatchObject({
      method: 'thread/turns/list',
      params: { threadId: 'thread-1', cursor: 'older' },
    });
    emit(child, { id: 4, result: { data: [], nextCursor: null } });
    expect((await events.next()).value).toEqual({
      type: 'history',
      messages: [
        {
          id: 'u1',
          role: 'user',
          text: 'Question',
          images: [{ mimeType: 'image/png', data: 'YWJj' }],
        },
        {
          id: 'tool1',
          role: 'tool',
          name: 'commandExecution',
          input: {
            id: 'tool1',
            type: 'commandExecution',
            command: 'git status',
            status: 'completed',
            aggregatedOutput: 'working tree clean',
          },
          output: 'working tree clean',
          isError: false,
        },
        {
          id: 'tool2',
          role: 'tool',
          name: 'fileChange',
          input: {
            id: 'tool2',
            type: 'fileChange',
            changes: [{ path: 'src/app.ts', kind: 'update' }],
            status: 'failed',
            aggregatedOutput: 'File change failed',
          },
          output: 'File change failed',
          isError: true,
        },
        { id: 'a1', role: 'assistant', text: 'Answer' },
      ],
    });
    expect(sent.some((message) => message.method === 'turn/start')).toBe(false);
    session.close();
  });

  it('reports a history read failure without emitting partial or empty history', async () => {
    const session = new CodexSession('codex', { cwd: '.', resumeSessionId: 'thread-1' });
    const events = session.events()[Symbol.asyncIterator]();
    emit(child, { id: 1, result: {} });
    await tick();
    emit(child, { id: 2, result: { thread: { id: 'thread-1' } } });
    expect((await events.next()).value).toMatchObject({ type: 'session_started' });
    await tick();
    emit(child, {
      id: 3,
      result: {
        data: [
          {
            items: [
              { id: 'u1', type: 'userMessage', content: [{ type: 'text', text: 'Question' }] },
            ],
          },
        ],
        nextCursor: 'next',
      },
    });
    await tick();
    emit(child, { id: 4, error: { code: -32601, message: 'unsupported' } });
    expect((await events.next()).value).toMatchObject({ type: 'error' });
    expect(sent.some((message) => message.method === 'turn/start')).toBe(false);
    await expect(events.next()).resolves.toMatchObject({ done: true });
  });

  it('sets danger-full-access sandbox when started in never approval mode', async () => {
    const session = new CodexSession('codex', { cwd: '.', permissionMode: 'never' });
    emit(child, { id: 1, result: {} });
    await tick();
    expect(sent[2]).toMatchObject({
      method: 'thread/start',
      params: { approvalPolicy: 'never', sandbox: 'danger-full-access' },
    });
    session.close();
  });
});
