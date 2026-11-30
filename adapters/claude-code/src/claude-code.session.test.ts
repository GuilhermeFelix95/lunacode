import type { Options, PermissionResult, Query, SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { describe, expect, it, vi } from 'vitest';
import type { SessionEvent } from '@luna/shared';
import { createClaudeCodeAdapter } from './claude-code.adapter';
import type { ClaudeGetSessionMessagesFn, ClaudeQueryFn } from './claude-code.session';

async function collect(events: AsyncIterable<SessionEvent>): Promise<SessionEvent[]> {
  const all: SessionEvent[] = [];
  for await (const e of events) all.push(e);
  return all;
}

function adapterWith(script: (options: Options) => AsyncGenerator<SDKMessage>) {
  const getSessionMessages = vi.fn().mockResolvedValue([]) as unknown as ClaudeGetSessionMessagesFn;
  const capture: {
    options?: Options;
    queryCalls: Parameters<ClaudeQueryFn>[0][];
    getSessionMessages: ClaudeGetSessionMessagesFn;
    initializationResult: ReturnType<typeof vi.fn>;
    applyFlagSettings: ReturnType<typeof vi.fn>;
    setModel: ReturnType<typeof vi.fn>;
  } = {
    queryCalls: [],
    getSessionMessages,
    initializationResult: vi.fn(() => Promise.resolve({})),
    applyFlagSettings: vi.fn(() => Promise.resolve()),
    setModel: vi.fn(() => Promise.resolve()),
  };
  const query: ClaudeQueryFn = (params) => {
    capture.queryCalls.push(params);
    capture.options = params.options ?? {};
    return Object.assign(script(capture.options), {
      interrupt: vi.fn(),
      setPermissionMode: vi.fn(),
      initializationResult: capture.initializationResult,
      applyFlagSettings: capture.applyFlagSettings,
      supportedModels: vi.fn(() =>
        Promise.resolve([
          {
            value: 'sonnet',
            displayName: 'Sonnet',
            description: 'Fast',
            supportsEffort: true,
            supportedEffortLevels: ['low', 'high'],
          },
          { value: 'old', displayName: 'Old', description: 'No effort' },
        ]),
      ),
      supportedCommands: vi.fn(() =>
        Promise.resolve([
          { name: 'compact', description: 'Compact', argumentHint: '', builtin: true },
          { name: 'my-skill', description: 'Mine', argumentHint: '<file>' },
          { name: 'plug:run', description: 'Plugin', argumentHint: '' },
        ]),
      ),
      usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET: vi.fn(() =>
        Promise.resolve({
          rate_limits_available: true,
          rate_limits: {
            five_hour: { utilization: 42, resets_at: '2026-01-01T05:00:00Z' },
            seven_day: { utilization: 10, resets_at: null },
          },
        }),
      ),
      setModel: capture.setModel,
      close: vi.fn(),
    }) as unknown as Query;
  };
  const adapter = createClaudeCodeAdapter({
    query,
    getSessionMessages,
    findExecutable: () => 'C:\\bin\\claude.exe',
  });
  return { adapter, capture };
}

describe('ClaudeCodeSession', () => {
  it('sends image attachments in the SDK user message', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    const session = await adapter.startSession({ cwd: '.' });
    const prompt = capture.queryCalls[0]?.prompt;
    if (!prompt || typeof prompt === 'string') throw new Error('Expected streaming input');
    session.send('Look', [{ mimeType: 'image/png', data: 'YWJj' }]);
    expect((await prompt[Symbol.asyncIterator]().next()).value).toMatchObject({
      message: {
        content: [
          { type: 'text', text: 'Look' },
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'YWJj' } },
        ],
      },
    });
    session.close();
  });
  it('passes the PATH executable, mode and resume id to the SDK', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    const session = await adapter.startSession({
      cwd: 'C:\\p',
      permissionMode: 'bypassPermissions',
      resumeSessionId: 'abc',
    });
    await collect(session.events());
    expect(capture.options).toMatchObject({
      cwd: 'C:\\p',
      pathToClaudeCodeExecutable: 'C:\\bin\\claude.exe',
      permissionMode: 'bypassPermissions',
      allowDangerouslySkipPermissions: true,
      resume: 'abc',
    });
  });

  it('emits native history on resume without submitting another prompt', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    vi.mocked(capture.getSessionMessages).mockResolvedValue([
      {
        type: 'user',
        uuid: 'user-1',
        session_id: 'abc',
        message: {
          content: [
            { type: 'text', text: 'Question' },
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'YWJj' } },
          ],
        },
        parent_tool_use_id: null,
        parent_agent_id: null,
      },
      {
        type: 'assistant',
        uuid: 'assistant-1',
        session_id: 'abc',
        message: {
          content: [
            { type: 'text', text: "I'll check" },
            { type: 'tool_use', id: 'tool-1', name: 'Bash', input: { command: 'pwd' } },
          ],
        },
        parent_tool_use_id: null,
        parent_agent_id: null,
      },
      {
        type: 'user',
        uuid: 'tool-result-1',
        session_id: 'abc',
        message: {
          content: [
            {
              type: 'tool_result',
              tool_use_id: 'tool-1',
              content: [{ type: 'text', text: 'Permission denied' }],
              is_error: true,
            },
            {
              type: 'tool_result',
              tool_use_id: 'missing-tool',
              content: [{ type: 'text', text: 'Unmatched output' }],
            },
          ],
        },
        parent_tool_use_id: null,
        parent_agent_id: null,
      },
      {
        type: 'assistant',
        uuid: 'assistant-2',
        session_id: 'abc',
        message: { content: [{ type: 'text', text: 'The command was denied.' }] },
        parent_tool_use_id: null,
        parent_agent_id: null,
      },
      {
        type: 'assistant',
        uuid: 'subagent-1',
        session_id: 'abc',
        message: { content: [{ type: 'text', text: 'Nested answer' }] },
        parent_tool_use_id: 'tool-1',
        parent_agent_id: null,
      },
    ]);
    const session = await adapter.startSession({ cwd: 'C:\\p', resumeSessionId: 'abc' });

    await expect(collect(session.events())).resolves.toEqual([
      {
        type: 'history',
        messages: [
          {
            id: 'user-1',
            role: 'user',
            text: 'Question',
            images: [{ mimeType: 'image/png', data: 'YWJj' }],
          },
          { id: 'assistant-1', role: 'assistant', text: "I'll check" },
          {
            id: 'tool-1',
            role: 'tool',
            name: 'Bash',
            input: { command: 'pwd' },
            output: 'Permission denied',
            isError: true,
          },
          { id: 'assistant-2', role: 'assistant', text: 'The command was denied.' },
        ],
      },
    ]);
    expect(capture.getSessionMessages).toHaveBeenCalledWith('abc', { dir: 'C:\\p' });
    expect(capture.initializationResult).toHaveBeenCalledOnce();
    expect(capture.initializationResult.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(capture.getSessionMessages).mock.invocationCallOrder[0] ?? Infinity,
    );
    expect(capture.queryCalls).toHaveLength(1);
    const prompt = capture.queryCalls[0]?.prompt;
    expect(typeof prompt).toBe('object');
    if (!prompt || typeof prompt === 'string') throw new Error('Expected streaming input.');
    session.close();
    await expect(prompt[Symbol.asyncIterator]().next()).resolves.toMatchObject({ done: true });
  });

  it('does not read history for a new session', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    const session = await adapter.startSession({ cwd: 'C:\\p' });
    await collect(session.events());
    expect(capture.getSessionMessages).not.toHaveBeenCalled();
  });

  it('reports history read failures without emitting history', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    vi.mocked(capture.getSessionMessages).mockRejectedValue(new Error('history unavailable'));
    const session = await adapter.startSession({ cwd: 'C:\\p', resumeSessionId: 'abc' });

    await expect(collect(session.events())).resolves.toEqual([
      { type: 'error', message: 'history unavailable' },
    ]);
  });

  it('uses the global session lookup when the resumed project directory moved', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    vi.mocked(capture.getSessionMessages)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          type: 'assistant',
          uuid: 'assistant-1',
          session_id: 'abc',
          message: { content: [{ type: 'text', text: 'Recovered answer' }] },
          parent_tool_use_id: null,
          parent_agent_id: null,
        },
      ]);
    const session = await adapter.startSession({ cwd: 'C:\\old-project', resumeSessionId: 'abc' });

    await expect(collect(session.events())).resolves.toEqual([
      {
        type: 'history',
        messages: [{ id: 'assistant-1', role: 'assistant', text: 'Recovered answer' }],
      },
    ]);
    expect(capture.getSessionMessages).toHaveBeenNthCalledWith(1, 'abc', {
      dir: 'C:\\old-project',
    });
    expect(capture.getSessionMessages).toHaveBeenNthCalledWith(2, 'abc');
  });

  it('does not emit history or query transcript when SDK initialization fails', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    vi.mocked(capture.initializationResult).mockRejectedValue(new Error('CLI startup failed'));
    const session = await adapter.startSession({ cwd: 'C:\\p', resumeSessionId: 'abc' });

    await expect(collect(session.events())).resolves.toEqual([
      { type: 'error', message: 'CLI startup failed' },
    ]);
    expect(capture.getSessionMessages).not.toHaveBeenCalled();
  });

  it('applies a known effort level to the session and rejects unknown ones', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    const session = await adapter.startSession({ cwd: '.' });
    await session.setEffort('xhigh');
    expect(capture.applyFlagSettings).toHaveBeenCalledWith({ effortLevel: 'xhigh' });
    await expect(session.setEffort('turbo')).rejects.toThrow();
  });

  it('reports the effort the CLI says it used when a turn stops', async () => {
    let release = (): void => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { adapter, capture } = adapterWith(async function* () {
      await gate;
      yield* [] as SDKMessage[];
    });
    const session = await adapter.startSession({ cwd: '.' });
    const stop = capture.options?.hooks?.Stop?.[0]?.hooks[0];
    const signal = new AbortController().signal;
    await stop?.({ hook_event_name: 'Stop', effort: { level: 'high' } } as never, undefined, {
      signal,
    });
    await stop?.({ hook_event_name: 'Stop' } as never, undefined, { signal });
    release();
    await expect(collect(session.events())).resolves.toEqual([
      { type: 'effort_applied', level: 'high' },
    ]);
  });

  it('lists the models the SDK reports and switches the model', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    const session = await adapter.startSession({ cwd: '.' });
    await expect(session.listModels()).resolves.toEqual([
      { id: 'sonnet', label: 'Sonnet', description: 'Fast', supportedEfforts: ['low', 'high'] },
      { id: 'old', label: 'Old', description: 'No effort', supportedEfforts: [] },
    ]);
    await session.setModel('sonnet');
    expect(capture.setModel).toHaveBeenCalledWith('sonnet');
  });

  it('reads the plan usage windows', async () => {
    const { adapter } = adapterWith(async function* () {});
    const session = await adapter.startSession({ cwd: '.' });
    await expect(session.getUsage()).resolves.toEqual({
      windows: [
        { id: 'five_hour', usedPercent: 42, resetsAt: Date.parse('2026-01-01T05:00:00Z') },
        { id: 'weekly', usedPercent: 10, resetsAt: null },
      ],
    });
  });

  it('lists native commands and skills with their origin', async () => {
    const { adapter } = adapterWith(async function* () {});
    const session = await adapter.startSession({ cwd: '.' });
    await expect(session.listCommands()).resolves.toEqual([
      { name: 'compact', insert: '/compact ', description: 'Compact', origin: 'cli' },
      {
        name: 'my-skill',
        insert: '/my-skill ',
        description: 'Mine',
        argumentHint: '<file>',
        origin: 'skill',
      },
      { name: 'plug:run', insert: '/plug:run ', description: 'Plugin', origin: 'plugin' },
    ]);
  });

  it('rejects unknown permission modes', async () => {
    const { adapter } = adapterWith(async function* () {});
    await expect(adapter.startSession({ cwd: '.', permissionMode: 'nope' })).rejects.toThrow(
      /Unknown/,
    );
  });

  it('turns canUseTool into a permission_request and applies the user decision', async () => {
    let decision: PermissionResult | null | undefined;
    const { adapter } = adapterWith(async function* (options) {
      decision = await options.canUseTool?.(
        'Bash',
        { command: 'ls' },
        {
          signal: new AbortController().signal,
          suggestions: [
            {
              type: 'addRules',
              rules: [{ toolName: 'Bash' }],
              behavior: 'allow',
              destination: 'session',
            },
          ],
          toolUseID: 't1',
          requestId: 'r1',
        },
      );
      yield* [];
    });
    const session = await adapter.startSession({ cwd: '.' });
    const seen: SessionEvent[] = [];
    for await (const event of session.events()) {
      seen.push(event);
      if (event.type === 'permission_request') {
        session.respondToPermission(event.request.id, { behavior: 'allow', alwaysAllow: true });
      }
    }
    expect(seen[0]).toMatchObject({
      type: 'permission_request',
      request: { toolName: 'Bash', toolCallId: 't1', canAlwaysAllow: true },
    });
    expect(decision).toMatchObject({
      behavior: 'allow',
      updatedInput: { command: 'ls' },
      updatedPermissions: [{ type: 'addRules' }],
    });
  });

  it('returns the chosen answers to the CLI as part of updatedInput', async () => {
    let decision: PermissionResult | null | undefined;
    const { adapter } = adapterWith(async function* (options) {
      decision = await options.canUseTool?.(
        'AskUserQuestion',
        { questions: [{ question: 'Style?' }] },
        { signal: new AbortController().signal, toolUseID: 't2', requestId: 'r2' },
      );
      yield* [];
    });
    const session = await adapter.startSession({ cwd: '.' });
    for await (const event of session.events()) {
      if (event.type === 'permission_request') {
        session.respondToPermission(event.request.id, {
          behavior: 'allow',
          answers: { 'Style?': 'Cool night' },
        });
      }
    }
    expect(decision).toMatchObject({
      behavior: 'allow',
      updatedInput: { questions: [{ question: 'Style?' }], answers: { 'Style?': 'Cool night' } },
    });
  });

  it('emits an error event when the SDK stream throws', async () => {
    const { adapter } = adapterWith(async function* () {
      yield* [];
      throw new Error('boom');
    });
    const session = await adapter.startSession({ cwd: '.' });
    expect(await collect(session.events())).toEqual([{ type: 'error', message: 'boom' }]);
  });
});
