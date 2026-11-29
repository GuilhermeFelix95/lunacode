import { describe, expect, it, vi } from 'vitest';
import type { SessionEnvelope, SessionEvent } from '@luna/shared';
import type { GitService } from './git.service';
import type { SessionManager, SessionMeta } from './session-manager.service';
import { OrchestratorService } from './orchestrator.service';

function createHarness(
  parentMeta: SessionMeta = { cliId: 'claude-code', cwd: '/repo', permissionMode: 'acceptEdits' },
) {
  const listeners = new Set<(envelope: SessionEnvelope) => void>();
  const started: Array<{ localId?: string; cliId: string; cwd: string; permissionMode?: string }> =
    [];
  const models: Array<{ localId: string; modelId: string }> = [];
  const sent: Array<{ localId: string; text: string }> = [];

  const sessions = {
    getMeta: vi.fn((id: string) => (id === 'parent-1' ? parentMeta : undefined)),
    onEvent: vi.fn((fn: (e: SessionEnvelope) => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }),
    start: vi.fn(
      async (req: { localId?: string; cliId: string; cwd: string; permissionMode?: string }) => {
        started.push(req);
        return { localId: req.localId ?? 'worker-1' };
      },
    ),
    setModel: vi.fn(async (localId: string, modelId: string) => {
      models.push({ localId, modelId });
    }),
    send: vi.fn((localId: string, text: string) => {
      sent.push({ localId, text });
      const emit = (event: SessionEvent) => {
        for (const fn of listeners) fn({ localId, event });
      };
      queueMicrotask(() => {
        emit({ type: 'text_delta', text: 'Plan ready: step 1, step 2.' });
        emit({ type: 'turn_completed', isError: false });
      });
    }),
    close: vi.fn(),
  } as unknown as SessionManager;

  const git = {
    addWorktree: vi.fn(async (_root: string, path: string) => ({ ok: true, path })),
  } as unknown as GitService;

  const taskEvents: string[] = [];
  const service = new OrchestratorService(sessions, git, (t) =>
    taskEvents.push(`${t.id}:${t.status}`),
  );

  return { service, sessions, git, started, models, sent, taskEvents };
}

describe('OrchestratorService', () => {
  it('rejects delegation when orchestrator mode is disabled', async () => {
    const { service } = createHarness();
    await expect(
      service.delegateTask('parent-1', { roleId: 'planner', title: 'Plan', brief: 'Do plan' }),
    ).rejects.toThrow(/not enabled/i);
  });

  it('delegates to the configured role, inherits permissionMode, sets model, and returns summary', async () => {
    const { service, started, models, sent, taskEvents } = createHarness();
    service.setConfig('parent-1', {
      enabled: true,
      roles: [
        {
          id: 'planner',
          name: 'Planejamento',
          cliId: 'antigravity',
          modelId: 'gemini-pro',
          instructions: 'Plan only.',
        },
      ],
    });

    const result = await service.delegateTask('parent-1', {
      roleId: 'planner',
      title: 'Design auth flow',
      brief: 'Inspect auth modules and propose a plan.',
      files: 'src/auth.ts',
    });

    expect(result.status).toBe('completed');
    expect(result.summary).toBe('Plan ready: step 1, step 2.');
    expect(started[0]).toMatchObject({
      cliId: 'antigravity',
      cwd: '/repo',
      permissionMode: 'acceptEdits',
    });
    expect(models).toEqual([{ localId: result.workerSessionId, modelId: 'gemini-pro' }]);
    expect(sent[0]?.text).toContain('Design auth flow');
    expect(sent[0]?.text).toContain('src/auth.ts');
    expect(service.isWorker(result.workerSessionId)).toBe(false);
    expect(taskEvents.some((e) => e.endsWith(':running'))).toBe(true);
    expect(taskEvents.some((e) => e.endsWith(':completed'))).toBe(true);
  });

  it('creates an isolated git worktree when worktree=true', async () => {
    const { service, git, started } = createHarness();
    service.setConfig('parent-1', {
      enabled: true,
      roles: [{ id: 'reviewer', name: 'Review', cliId: 'codex', modelId: null }],
    });

    const result = await service.delegateTask('parent-1', {
      roleId: 'reviewer',
      title: 'Parallel review',
      brief: 'Check for bugs.',
      worktree: true,
    });

    expect(git.addWorktree).toHaveBeenCalledTimes(1);
    expect(result.worktreePath).toBeDefined();
    expect(started[0]?.cwd).toBe(result.worktreePath);
  });

  it('uses each role native permissionMode and never forwards an incompatible parent mode', async () => {
    const { service, started } = createHarness({
      cliId: 'antigravity',
      cwd: '/repo',
      permissionMode: 'bypass',
    });
    const fakeRegistry = {
      get: vi.fn((id: string) =>
        id === 'claude-code'
          ? {
              permissionModes: [
                { id: 'default', label: 'Default', skipsApproval: false },
                { id: 'bypassPermissions', label: 'Bypass', skipsApproval: true },
              ],
            }
          : { permissionModes: [{ id: 'bypass', label: 'Allow all', skipsApproval: true }] },
      ),
    };
    const svc = new OrchestratorService(
      (service as unknown as { sessions: SessionManager }).sessions,
      (service as unknown as { git: GitService }).git,
      undefined,
      undefined,
      fakeRegistry as unknown as import('./adapter-registry.service').AdapterRegistry,
    );

    svc.setConfig('parent-1', {
      enabled: true,
      roles: [
        {
          id: 'exec',
          name: 'Executor',
          cliId: 'claude-code',
          modelId: 'sonnet',
          permissionMode: 'bypassPermissions',
        },
        {
          id: 'fallback',
          name: 'Fallback',
          cliId: 'claude-code',
          modelId: null,
        },
      ],
    });

    await svc.delegateTask('parent-1', { roleId: 'exec', title: 'Run', brief: 'Do it' });
    expect(started[0]?.permissionMode).toBe('bypassPermissions');

    await svc.delegateTask('parent-1', { roleId: 'fallback', title: 'Run 2', brief: 'Do it' });
    expect(started[1]?.permissionMode).toBeUndefined();
  });

  it('captures worker context_usage, costUsd, and durationMs on completed task', async () => {
    const listeners = new Set<(env: { localId: string; event: SessionEvent }) => void>();
    const sessions = {
      getMeta: () => ({ cliId: 'antigravity', cwd: '/repo', permissionMode: 'bypass' }),
      onEvent: (fn: (env: { localId: string; event: SessionEvent }) => void) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      start: vi.fn(async ({ localId }: { localId?: string }) => ({ localId: localId ?? 'w1' })),
      setModel: vi.fn(async () => undefined),
      setEffort: vi.fn(async () => undefined),
      close: vi.fn(),
      send: vi.fn((localId: string) => {
        queueMicrotask(() => {
          for (const l of listeners) {
            l({
              localId,
              event: { type: 'context_usage', usedTokens: 12_500, maxTokens: 200_000 },
            });
            l({ localId, event: { type: 'text_delta', text: 'Done!' } });
            l({
              localId,
              event: { type: 'turn_completed', isError: false, costUsd: 0.042, durationMs: 3200 },
            });
          }
        });
      }),
    } as unknown as SessionManager;

    const svc = new OrchestratorService(sessions, {
      addWorktree: vi.fn(),
    } as unknown as GitService);
    svc.setConfig('parent-1', {
      enabled: true,
      roles: [{ id: 'exec', name: 'Executor', cliId: 'claude-code', modelId: 'sonnet' }],
    });

    const rec = await svc.delegateTask('parent-1', { roleId: 'exec', title: 'Build', brief: 'Go' });
    expect(rec.status).toBe('completed');
    expect(rec.usedTokens).toBe(12_500);
    expect(rec.maxTokens).toBe(200_000);
    expect(rec.costUsd).toBe(0.042);
    expect(rec.durationMs).toBe(3200);
    expect(sessions.close).toHaveBeenCalledWith(rec.workerSessionId);

    svc.clearSession('parent-1');
    expect(svc.getConfig('parent-1').enabled).toBe(false);
    expect(svc.listTasks('parent-1')).toEqual([]);
  });
});
