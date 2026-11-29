import { describe, expect, it } from 'vitest';
import type { OrchestratorRole, OrchestratorTaskRecord } from '@luna/shared';
import { buildOrchestratorStage } from './orchestrator-stage.logic';

const ROLES: OrchestratorRole[] = [
  { id: 'executor', name: 'Execução', cliId: 'claude-code', modelId: 'sonnet' },
  { id: 'reviewer', name: 'Revisão', cliId: 'antigravity', modelId: 'gemini-4-hydrogen' },
  { id: 'bugfix', name: 'Correção de Bugs', cliId: 'codex', modelId: 'gpt-5' },
];

function task(
  partial: Partial<OrchestratorTaskRecord> & { id: string; roleId: string },
): OrchestratorTaskRecord {
  return {
    parentSessionId: 's1',
    workerSessionId: `orch-${partial.id}`,
    roleName: ROLES.find((r) => r.id === partial.roleId)?.name ?? partial.roleId,
    cliId: ROLES.find((r) => r.id === partial.roleId)?.cliId ?? 'antigravity',
    modelId: ROLES.find((r) => r.id === partial.roleId)?.modelId ?? null,
    title: 'Task title',
    brief: 'Task brief',
    cwd: '/repo',
    status: 'completed',
    startedAt: 1000,
    ...partial,
  };
}

describe('buildOrchestratorStage', () => {
  it('returns standby idle state when no tasks exist', () => {
    const stage = buildOrchestratorStage(ROLES, []);
    expect(stage.interaction.kind).toBe('idle');
    expect(stage.agents).toHaveLength(3);
    expect(stage.agents.every((a) => a.state === 'idle')).toBe(true);
  });

  it('shows maestro dispatch beam when a role starts running', () => {
    const stage = buildOrchestratorStage(ROLES, [
      task({ id: 't1', roleId: 'executor', status: 'running', title: 'Build landing page' }),
    ]);
    expect(stage.interaction.kind).toBe('dispatch');
    expect(stage.interaction.beams).toEqual([
      { id: 'dispatch-executor', from: 'maestro', to: 'executor', tone: 'accent' },
    ]);
    expect(stage.agents.find((a) => a.id === 'executor')?.state).toBe('working');
  });

  it('detects reviewer calling out executor to fix a bug', () => {
    const stage = buildOrchestratorStage(ROLES, [
      task({ id: 't1', roleId: 'executor', status: 'completed', title: 'Build landing page' }),
      task({
        id: 't2',
        roleId: 'reviewer',
        status: 'completed',
        title: 'Review landing page',
        summary: 'Encontrou bug de contraste nos botões.',
      }),
      task({
        id: 't3',
        roleId: 'executor',
        status: 'running',
        title: 'Fix button contrast bug',
        brief: 'Corrigir apontamentos da revisão.',
      }),
    ]);

    expect(stage.interaction.kind).toBe('review_callout');
    expect(stage.interaction.tone).toBe('warning');
    expect(stage.interaction.fromId).toBe('reviewer');
    expect(stage.interaction.toId).toBe('executor');
    expect(stage.interaction.beams[0]).toMatchObject({
      from: 'reviewer',
      to: 'executor',
      tone: 'warning',
      callout: true,
    });
    expect(stage.agents.find((a) => a.id === 'reviewer')?.state).toBe('flagged');
    expect(stage.agents.find((a) => a.id === 'executor')?.state).toBe('working');
  });

  it('detects error handoff when another agent picks up after a failure', () => {
    const stage = buildOrchestratorStage(ROLES, [
      task({ id: 't1', roleId: 'executor', status: 'failed', error: 'Build failed' }),
      task({ id: 't2', roleId: 'bugfix', status: 'running', title: 'Recover build error' }),
    ]);

    expect(stage.interaction.kind).toBe('error_handoff');
    expect(stage.interaction.fromId).toBe('executor');
    expect(stage.interaction.toId).toBe('bugfix');
    expect(stage.interaction.beams[0]?.callout).toBe(true);
  });

  it('highlights reviewer feedback when review finishes with issues', () => {
    const stage = buildOrchestratorStage(ROLES, [
      task({ id: 't1', roleId: 'executor', status: 'completed' }),
      task({
        id: 't2',
        roleId: 'reviewer',
        status: 'completed',
        summary: 'Found contrast bug and missing aria-label.',
      }),
    ]);

    expect(stage.interaction.kind).toBe('review_feedback');
    expect(stage.agents.find((a) => a.id === 'reviewer')?.state).toBe('flagged');
  });
});
