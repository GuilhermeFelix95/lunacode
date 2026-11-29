import { describe, expect, it } from 'vitest';
import type { OrchestratorTaskRecord, UsageWindow } from '@luna/shared';
import { computeQuotaDeltas, summarizeOrchestratorUsage } from './orchestrator-usage.logic';

function makeTask(
  partial: Partial<OrchestratorTaskRecord> & { id: string },
): OrchestratorTaskRecord {
  return {
    parentSessionId: 's1',
    workerSessionId: `orch-${partial.id}`,
    roleId: 'executor',
    roleName: 'Execução',
    cliId: 'claude-code',
    modelId: 'sonnet',
    title: 'Task',
    brief: 'Brief',
    cwd: '/repo',
    status: 'completed',
    startedAt: 1000,
    finishedAt: 5000,
    ...partial,
  };
}

describe('summarizeOrchestratorUsage', () => {
  it('aggregates tokens, cost, and duration by role and CLI', () => {
    const summary = summarizeOrchestratorUsage([
      makeTask({
        id: 't1',
        roleId: 'executor',
        roleName: 'Execução',
        cliId: 'claude-code',
        usedTokens: 10_000,
        maxTokens: 200_000,
        costUsd: 0.03,
        durationMs: 4200,
      }),
      makeTask({
        id: 't2',
        roleId: 'reviewer',
        roleName: 'Revisão',
        cliId: 'antigravity',
        modelId: 'gemini-4-hydrogen',
        usedTokens: 6_500,
        maxTokens: 1_000_000,
        durationMs: 2800,
      }),
      makeTask({
        id: 't3',
        roleId: 'executor',
        roleName: 'Execução',
        cliId: 'claude-code',
        usedTokens: 4_000,
        maxTokens: 200_000,
        costUsd: 0.015,
        durationMs: 1800,
      }),
    ]);

    expect(summary.taskCount).toBe(3);
    expect(summary.totalWorkerTokens).toBe(20_500);
    expect(summary.hasCost).toBe(true);
    expect(summary.totalCostUsd).toBeCloseTo(0.045);
    expect(summary.totalDurationMs).toBe(8800);
    expect(summary.byRole).toHaveLength(2);
    expect(summary.byRole[0]).toMatchObject({ roleId: 'executor', calls: 2, usedTokens: 14_000 });
    expect(summary.byCli).toHaveLength(2);
  });
});

describe('computeQuotaDeltas', () => {
  it('computes before/after quota deltas per CLI window', () => {
    const baseline: Record<string, UsageWindow[]> = {
      'claude-code': [{ id: 'five_hour', usedPercent: 12, resetsAt: null }],
    };
    const current: Record<string, UsageWindow[]> = {
      'claude-code': [{ id: 'five_hour', usedPercent: 15, resetsAt: null }],
    };
    const deltas = computeQuotaDeltas(baseline, current);
    expect(deltas).toEqual([
      {
        cliId: 'claude-code',
        windowId: ':five_hour',
        label: '5h',
        before: 12,
        after: 15,
        delta: 3,
      },
    ]);
  });
});
