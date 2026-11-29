import { create } from 'zustand';
import type {
  OrchestratorRole,
  OrchestratorSessionConfig,
  OrchestratorTaskRecord,
  PermissionRequest,
} from '@luna/shared';
import { luna } from '../../ipc/luna';

const EMPTY_CONFIG: OrchestratorSessionConfig = { enabled: false, roles: [] };
const EMPTY_TASKS: OrchestratorTaskRecord[] = [];

interface OrchestratorStore {
  configBySession: Record<string, OrchestratorSessionConfig>;
  tasksBySession: Record<string, OrchestratorTaskRecord[]>;
  pendingPermissions: Record<string, PermissionRequest[]>;
  injectedSnapshot: Record<string, string>;
  draftInterviewBySession: Record<string, boolean>;
  markDraftInterview(sessionId: string, pending: boolean): void;
  setConfig(sessionId: string, config: OrchestratorSessionConfig): Promise<void>;
  applyConfigEvent(sessionId: string, config: OrchestratorSessionConfig): void;
  upsertTask(task: OrchestratorTaskRecord): void;
  pushWorkerPermission(workerSessionId: string, request: PermissionRequest): void;
  clearWorkerPermission(workerSessionId: string, requestId: string): void;
  decorateOutgoing(sessionId: string, text: string): string;
}

export function buildOrchestratorInterviewPrompt(): string {
  return [
    '[Luna Orchestrator — Setup Interview]',
    'The user wants to set up multi-agent Orchestrator mode for this session.',
    '1. First call `list_available_agents` from `luna-orchestrator` to see which CLIs and models are installed.',
    '2. Interview the user concisely in their language (one short round at a time) using `ask_user` from `luna-orchestrator` so they get a native clickable selector (and if `answered` is false, invite them to type their preferences freely) to decide:',
    '   - Which specialist roles they want (suggest Planner, Executor, Review/Bugfix, Frontend, Backend, or custom).',
    '   - Which CLI and model should handle each role.',
    '3. Once the user confirms (either via the selector or by typing their preferences), call `configure_roles` from `luna-orchestrator` with `enabled: true` and the chosen roles.',
    '4. From then on, act as the Maestro: use `delegate_task` with focused briefs (`title`, `brief`, `files`, `acceptance`, and `worktree: true` only for parallel tasks) and synthesize the results.',
  ].join('\n');
}

export function buildOrchestratorPreamble(roles: OrchestratorRole[]): string {
  const lines = roles.map(
    (r) =>
      `- ${r.id} (${r.name}): cli=${r.cliId}, model=${r.modelId ?? 'default'}${r.instructions ? ` — ${r.instructions}` : ''}`,
  );
  return [
    '[Luna Orchestrator Active]',
    'You are the Maestro for this session. You have MCP tools `list_available_agents`, `configure_roles`, `list_roles`, and `delegate_task` from `luna-orchestrator`.',
    'Configured specialist roles:',
    ...lines,
    'Delegate planning, implementation, or review/bugfix subtasks to the matching role with a focused brief (`title`, `brief`, `files`, `acceptance`), and synthesize the returned results for the user. If the user asks to change roles/models, call `configure_roles`.',
  ].join('\n');
}

export const useOrchestratorStore = create<OrchestratorStore>()((set, get) => ({
  configBySession: {},
  tasksBySession: {},
  pendingPermissions: {},
  injectedSnapshot: {},
  draftInterviewBySession: {},

  markDraftInterview: (sessionId, pending) =>
    set((s) => ({
      draftInterviewBySession: { ...s.draftInterviewBySession, [sessionId]: pending },
    })),

  setConfig: async (sessionId, config) => {
    await luna.orchestrator.setConfig(sessionId, config);
    set((s) => ({
      configBySession: { ...s.configBySession, [sessionId]: config },
    }));
  },

  applyConfigEvent: (sessionId, config) =>
    set((s) => ({
      configBySession: { ...s.configBySession, [sessionId]: config },
    })),

  upsertTask: (task) =>
    set((s) => {
      const current = s.tasksBySession[task.parentSessionId] ?? EMPTY_TASKS;
      const exists = current.some((t) => t.id === task.id);
      const next = exists ? current.map((t) => (t.id === task.id ? task : t)) : [...current, task];
      return { tasksBySession: { ...s.tasksBySession, [task.parentSessionId]: next } };
    }),

  pushWorkerPermission: (workerSessionId, request) =>
    set((s) => {
      const list = s.pendingPermissions[workerSessionId] ?? [];
      return {
        pendingPermissions: { ...s.pendingPermissions, [workerSessionId]: [...list, request] },
      };
    }),

  clearWorkerPermission: (workerSessionId, requestId) =>
    set((s) => {
      const list = (s.pendingPermissions[workerSessionId] ?? []).filter((r) => r.id !== requestId);
      return { pendingPermissions: { ...s.pendingPermissions, [workerSessionId]: list } };
    }),

  decorateOutgoing: (sessionId, text) => {
    if (text.startsWith('[Luna Orchestrator')) return text;
    if (get().draftInterviewBySession[sessionId]) {
      set((s) => ({
        draftInterviewBySession: { ...s.draftInterviewBySession, [sessionId]: false },
      }));
      return `${buildOrchestratorInterviewPrompt()}\n\n---\n\n${text}`;
    }
    const config = get().configBySession[sessionId] ?? EMPTY_CONFIG;
    if (!config.enabled || config.roles.length === 0) return text;
    const snapshot = JSON.stringify(config.roles);
    if (get().injectedSnapshot[sessionId] === snapshot) return text;
    set((s) => ({ injectedSnapshot: { ...s.injectedSnapshot, [sessionId]: snapshot } }));
    return `${buildOrchestratorPreamble(config.roles)}\n\n---\n\n${text}`;
  },
}));
