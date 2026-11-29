import type { OrchestratorTaskRecord, UsageWindow } from '@luna/shared';

export interface RoleUsageRow {
  roleId: string;
  roleName: string;
  cliId: string;
  modelId: string | null;
  calls: number;
  usedTokens: number;
  maxTokens: number;
  costUsd: number;
  hasCost: boolean;
  durationMs: number;
}

export interface CliUsageRow {
  cliId: string;
  calls: number;
  usedTokens: number;
  costUsd: number;
  hasCost: boolean;
  durationMs: number;
}

export interface QuotaDeltaRow {
  cliId: string;
  windowId: string;
  label: string;
  before: number;
  after: number;
  delta: number;
}

export interface OrchestratorUsageSummary {
  taskCount: number;
  totalWorkerTokens: number;
  totalCostUsd: number;
  hasCost: boolean;
  totalDurationMs: number;
  byRole: RoleUsageRow[];
  byCli: CliUsageRow[];
}

export function summarizeOrchestratorUsage(
  tasks: OrchestratorTaskRecord[],
  now = Date.now(),
): OrchestratorUsageSummary {
  const byRoleMap = new Map<string, RoleUsageRow>();
  const byCliMap = new Map<string, CliUsageRow>();

  let totalWorkerTokens = 0;
  let totalCostUsd = 0;
  let hasCost = false;
  let totalDurationMs = 0;

  for (const task of tasks) {
    const dur = task.durationMs ?? Math.max(0, (task.finishedAt ?? now) - task.startedAt);
    const tokens = task.usedTokens ?? 0;
    const cost = task.costUsd ?? 0;
    const taskHasCost = task.costUsd !== undefined;

    totalWorkerTokens += tokens;
    totalDurationMs += dur;
    if (taskHasCost) {
      totalCostUsd += cost;
      hasCost = true;
    }

    const existingRole = byRoleMap.get(task.roleId);
    if (existingRole) {
      existingRole.calls += 1;
      existingRole.usedTokens += tokens;
      existingRole.maxTokens = Math.max(existingRole.maxTokens, task.maxTokens ?? 0);
      existingRole.durationMs += dur;
      if (taskHasCost) {
        existingRole.costUsd += cost;
        existingRole.hasCost = true;
      }
      if (task.modelId) existingRole.modelId = task.modelId;
    } else {
      byRoleMap.set(task.roleId, {
        roleId: task.roleId,
        roleName: task.roleName,
        cliId: task.cliId,
        modelId: task.modelId,
        calls: 1,
        usedTokens: tokens,
        maxTokens: task.maxTokens ?? 0,
        costUsd: cost,
        hasCost: taskHasCost,
        durationMs: dur,
      });
    }

    const existingCli = byCliMap.get(task.cliId);
    if (existingCli) {
      existingCli.calls += 1;
      existingCli.usedTokens += tokens;
      existingCli.durationMs += dur;
      if (taskHasCost) {
        existingCli.costUsd += cost;
        existingCli.hasCost = true;
      }
    } else {
      byCliMap.set(task.cliId, {
        cliId: task.cliId,
        calls: 1,
        usedTokens: tokens,
        costUsd: cost,
        hasCost: taskHasCost,
        durationMs: dur,
      });
    }
  }

  return {
    taskCount: tasks.length,
    totalWorkerTokens,
    totalCostUsd,
    hasCost,
    totalDurationMs,
    byRole: Array.from(byRoleMap.values()),
    byCli: Array.from(byCliMap.values()),
  };
}

export function computeQuotaDeltas(
  baselineByCli: Record<string, UsageWindow[]>,
  currentByCli: Record<string, UsageWindow[]>,
): QuotaDeltaRow[] {
  const rows: QuotaDeltaRow[] = [];
  for (const [cliId, currentWindows] of Object.entries(currentByCli)) {
    const baseWindows = baselineByCli[cliId];
    if (!baseWindows || baseWindows.length === 0) continue;
    for (const cur of currentWindows) {
      const prev = baseWindows.find((w) => w.id === cur.id && w.group === cur.group);
      if (!prev) continue;
      const before = Math.round(prev.usedPercent);
      const after = Math.round(cur.usedPercent);
      const windowLabel = cur.id === 'five_hour' ? '5h' : '7d';
      rows.push({
        cliId,
        windowId: `${cur.group ?? ''}:${cur.id}`,
        label: cur.group ? `${cur.group} · ${windowLabel}` : windowLabel,
        before,
        after,
        delta: after - before,
      });
    }
  }
  return rows;
}
