import type { OrchestratorRole, OrchestratorTaskRecord } from '@luna/shared';

export type StageAgentState = 'idle' | 'working' | 'done' | 'flagged' | 'error';

export type StageInteractionKind =
  | 'idle'
  | 'dispatch'
  | 'review_callout'
  | 'error_handoff'
  | 'review_feedback'
  | 'failed'
  | 'completed';

export type StageTone = 'neutral' | 'accent' | 'warning' | 'danger' | 'success';

export interface StageAgentNode {
  id: string;
  name: string;
  cliId: string;
  modelId: string | null;
  state: StageAgentState;
  latestTask: OrchestratorTaskRecord | null;
  taskCount: number;
}

export interface StageBeam {
  id: string;
  from: string; // 'maestro' or roleId
  to: string; // 'maestro' or roleId
  tone: StageTone;
  callout?: boolean;
}

export interface StageInteraction {
  kind: StageInteractionKind;
  tone: StageTone;
  fromId: string;
  toId: string;
  fromName?: string;
  toName?: string;
  taskTitle?: string;
  beams: StageBeam[];
}

export interface OrchestratorStageModel {
  agents: StageAgentNode[];
  interaction: StageInteraction;
  runningCount: number;
  completedCount: number;
  failedCount: number;
}

const REVIEW_ROLE_RE = /review|revis|qa|test|audit/i;
const FIX_ROLE_RE = /exec|bug|fix|front|back|dev|impl/i;
const ISSUE_TEXT_RE =
  /\b(bug|fix|fixes|fixed|corrig|ajust|erro|error|issue|problem|problema|falh|quebr|contraste|review|revis|feedback|apontament)\w*/i;

function isReviewRole(roleId: string, roleName: string): boolean {
  return REVIEW_ROLE_RE.test(roleId) || REVIEW_ROLE_RE.test(roleName);
}

function isFixRole(roleId: string, roleName: string): boolean {
  return FIX_ROLE_RE.test(roleId) || FIX_ROLE_RE.test(roleName);
}

function mentionsIssues(text: string | undefined): boolean {
  return Boolean(text && ISSUE_TEXT_RE.test(text));
}

/**
 * Derives the live animated stage model (nodes, states, and inter-agent beams/callouts)
 * from configured roles and the chronological list of delegated tasks.
 */
export function buildOrchestratorStage(
  roles: OrchestratorRole[],
  tasks: OrchestratorTaskRecord[],
): OrchestratorStageModel {
  const byId = new Map<string, StageAgentNode>();

  for (const role of roles) {
    byId.set(role.id, {
      id: role.id,
      name: role.name,
      cliId: role.cliId,
      modelId: role.modelId,
      state: 'idle',
      latestTask: null,
      taskCount: 0,
    });
  }

  for (const task of tasks) {
    const existing = byId.get(task.roleId);
    const state: StageAgentState =
      task.status === 'running' ? 'working' : task.status === 'failed' ? 'error' : 'done';
    if (existing) {
      existing.latestTask = task;
      existing.taskCount += 1;
      existing.state = state;
      if (task.modelId) existing.modelId = task.modelId;
    } else {
      byId.set(task.roleId, {
        id: task.roleId,
        name: task.roleName,
        cliId: task.cliId,
        modelId: task.modelId,
        state,
        latestTask: task,
        taskCount: 1,
      });
    }
  }

  const running = tasks.filter((t) => t.status === 'running');
  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const failedCount = tasks.filter((t) => t.status === 'failed').length;
  const latest = tasks[tasks.length - 1] ?? null;
  const previous = tasks.length >= 2 ? (tasks[tasks.length - 2] ?? null) : null;

  let interaction: StageInteraction = {
    kind: 'idle',
    tone: 'neutral',
    fromId: 'maestro',
    toId: 'maestro',
    beams: [],
  };

  if (running.length > 0) {
    const active = running[running.length - 1]!;
    const activeIndex = tasks.lastIndexOf(active);
    const beforeActive = activeIndex > 0 ? (tasks[activeIndex - 1] ?? null) : null;

    const reviewCallout =
      beforeActive &&
      beforeActive.roleId !== active.roleId &&
      beforeActive.status === 'completed' &&
      isReviewRole(beforeActive.roleId, beforeActive.roleName) &&
      (isFixRole(active.roleId, active.roleName) ||
        mentionsIssues(active.title) ||
        mentionsIssues(active.brief) ||
        mentionsIssues(beforeActive.summary));

    const errorHandoff =
      !reviewCallout &&
      beforeActive &&
      beforeActive.roleId !== active.roleId &&
      beforeActive.status === 'failed';

    if (reviewCallout && beforeActive) {
      const reviewerNode = byId.get(beforeActive.roleId);
      if (reviewerNode && reviewerNode.state !== 'working') {
        reviewerNode.state = 'flagged';
      }
      interaction = {
        kind: 'review_callout',
        tone: 'warning',
        fromId: beforeActive.roleId,
        toId: active.roleId,
        fromName: beforeActive.roleName,
        toName: active.roleName,
        taskTitle: active.title,
        beams: [
          {
            id: `callout-${beforeActive.roleId}-${active.roleId}`,
            from: beforeActive.roleId,
            to: active.roleId,
            tone: 'warning',
            callout: true,
          },
          ...running
            .filter((t) => t.roleId !== active.roleId)
            .map((t) => ({
              id: `dispatch-${t.roleId}`,
              from: 'maestro',
              to: t.roleId,
              tone: 'accent' as const,
            })),
        ],
      };
    } else if (errorHandoff && beforeActive) {
      interaction = {
        kind: 'error_handoff',
        tone: 'danger',
        fromId: beforeActive.roleId,
        toId: active.roleId,
        fromName: beforeActive.roleName,
        toName: active.roleName,
        taskTitle: active.title,
        beams: [
          {
            id: `recover-${beforeActive.roleId}-${active.roleId}`,
            from: beforeActive.roleId,
            to: active.roleId,
            tone: 'danger',
            callout: true,
          },
        ],
      };
    } else {
      interaction = {
        kind: 'dispatch',
        tone: 'accent',
        fromId: 'maestro',
        toId: active.roleId,
        toName: active.roleName,
        taskTitle: active.title,
        beams: running.map((t) => ({
          id: `dispatch-${t.roleId}`,
          from: 'maestro',
          to: t.roleId,
          tone: 'accent' as const,
        })),
      };
    }
  } else if (latest) {
    if (latest.status === 'failed') {
      interaction = {
        kind: 'failed',
        tone: 'danger',
        fromId: latest.roleId,
        toId: 'maestro',
        fromName: latest.roleName,
        taskTitle: latest.title,
        beams: [
          {
            id: `fail-${latest.roleId}`,
            from: latest.roleId,
            to: 'maestro',
            tone: 'danger',
          },
        ],
      };
    } else if (
      isReviewRole(latest.roleId, latest.roleName) &&
      mentionsIssues(latest.summary) &&
      (!previous || previous.roleId !== latest.roleId)
    ) {
      const reviewerNode = byId.get(latest.roleId);
      if (reviewerNode) reviewerNode.state = 'flagged';
      interaction = {
        kind: 'review_feedback',
        tone: 'warning',
        fromId: latest.roleId,
        toId: 'maestro',
        fromName: latest.roleName,
        taskTitle: latest.title,
        beams: [
          {
            id: `feedback-${latest.roleId}`,
            from: latest.roleId,
            to: 'maestro',
            tone: 'warning',
            callout: true,
          },
        ],
      };
    } else {
      interaction = {
        kind: 'completed',
        tone: 'success',
        fromId: latest.roleId,
        toId: 'maestro',
        fromName: latest.roleName,
        taskTitle: latest.title,
        beams: [
          {
            id: `done-${latest.roleId}`,
            from: latest.roleId,
            to: 'maestro',
            tone: 'success',
          },
        ],
      };
    }
  }

  return {
    agents: Array.from(byId.values()),
    interaction,
    runningCount: running.length,
    completedCount,
    failedCount,
  };
}
