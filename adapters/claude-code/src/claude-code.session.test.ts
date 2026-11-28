import type { Options, PermissionResult, Query, SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { describe, expect, it, vi } from 'vitest';
import type { SessionEvent } from '@luna/shared';
import { createClaudeCodeAdapter } from './claude-code.adapter';
import type { ClaudeQueryFn } from './claude-code.session';

async function collect(events: AsyncIterable<SessionEvent>): Promise<SessionEvent[]> {
  const all: SessionEvent[] = [];
  for await (const e of events) all.push(e);
  return all;
}

function adapterWith(script: (options: Options) => AsyncGenerator<SDKMessage>) {
  const capture: {
    options?: Options;
    applyFlagSettings: ReturnType<typeof vi.fn>;
    setModel: ReturnType<typeof vi.fn>;
  } = {
    applyFlagSettings: vi.fn(() => Promise.resolve()),
    setModel: vi.fn(() => Promise.resolve()),
  };
  const query: ClaudeQueryFn = (params) => {
    capture.options = params.options ?? {};
    return Object.assign(script(capture.options), {
      interrupt: vi.fn(),
      setPermissionMode: vi.fn(),
      applyFlagSettings: capture.applyFlagSettings,
      supportedModels: vi.fn(() =>
        Promise.resolve([{ value: 'sonnet', displayName: 'Sonnet', description: 'Fast' }]),
      ),
      setModel: capture.setModel,
      close: vi.fn(),
    }) as unknown as Query;
  };
  const adapter = createClaudeCodeAdapter({ query, findExecutable: () => 'C:\\bin\\claude.exe' });
  return { adapter, capture };
}

describe('ClaudeCodeSession', () => {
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

  it('applies a known effort level to the session and rejects unknown ones', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    const session = await adapter.startSession({ cwd: '.' });
    await session.setEffort('xhigh');
    expect(capture.applyFlagSettings).toHaveBeenCalledWith({ effortLevel: 'xhigh' });
    await expect(session.setEffort('turbo')).rejects.toThrow();
  });

  it('lists the models the SDK reports and switches the model', async () => {
    const { adapter, capture } = adapterWith(async function* () {});
    const session = await adapter.startSession({ cwd: '.' });
    await expect(session.listModels()).resolves.toEqual([
      { id: 'sonnet', label: 'Sonnet', description: 'Fast' },
    ]);
    await session.setModel('sonnet');
    expect(capture.setModel).toHaveBeenCalledWith('sonnet');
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

  it('emits an error event when the SDK stream throws', async () => {
    const { adapter } = adapterWith(async function* () {
      yield* [];
      throw new Error('boom');
    });
    const session = await adapter.startSession({ cwd: '.' });
    expect(await collect(session.events())).toEqual([{ type: 'error', message: 'boom' }]);
  });
});
