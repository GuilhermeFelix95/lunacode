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

export interface RolePreset {
  id: string;
  labelKey: string;
  defaultCliId: string;
  instructions: string;
}

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: 'planner',
    labelKey: 'orchestrator.presets.planner',
    defaultCliId: 'antigravity',
    instructions: 'Analyze the codebase and produce a concise, step-by-step implementation plan.',
  },
  {
    id: 'executor',
    labelKey: 'orchestrator.presets.executor',
    defaultCliId: 'claude-code',
    instructions: 'Implement the planned changes cleanly and verify with tests.',
  },
  {
    id: 'reviewer',
    labelKey: 'orchestrator.presets.reviewer',
    defaultCliId: 'codex',
    instructions: 'Review the changes for bugs, edge cases, and regressions, and fix any issues.',
  },
  {
    id: 'frontend',
    labelKey: 'orchestrator.presets.frontend',
    defaultCliId: 'claude-code',
    instructions: 'Handle UI components, styling, accessibility, and frontend state.',
  },
  {
    id: 'backend',
    labelKey: 'orchestrator.presets.backend',
    defaultCliId: 'codex',
    instructions: 'Handle main-process services, APIs, IPC contracts, and unit tests.',
  },
];

interface OrchestratorStore {
  configBySession: Record<string, OrchestratorSessionConfig>;
  tasksBySession: Record<string, OrchestratorTaskRecord[]>;
  pendingPermissions: Record<string, PermissionRequest[]>;
  injectedSnapshot: Record<string, string>;
  pendingDraftConfig: OrchestratorSessionConfig | null;
  setPendingDraftConfig(config: OrchestratorSessionConfig | null): void;
  setConfig(sessionId: string, config: OrchestratorSessionConfig): Promise<void>;
  applyConfigEvent(sessionId: string, config: OrchestratorSessionConfig): void;
  upsertTask(task: OrchestratorTaskRecord): void;
  pushWorkerPermission(workerSessionId: string, request: PermissionRequest): void;
  clearWorkerPermission(workerSessionId: string, requestId: string): void;
  decorateOutgoing(sessionId: string, text: string): string;
}

export function buildOrchestratorPreamble(roles: OrchestratorRole[]): string {
  const lines = roles.map(
    (r) =>
      `- ${r.id} (${r.name}): cli=${r.cliId}, model=${r.modelId ?? 'default'}${r.instructions ? ` — ${r.instructions}` : ''}`,
  );
  return [
    '[Luna Orchestrator Active]',
    'You are the Maestro for this session. You have MCP tools `list_roles` and `delegate_task` from `luna-orchestrator`.',
    'Configured specialist roles:',
    ...lines,
    'Delegate planning, implementation, or review/bugfix subtasks to the matching role with a focused brief (`title`, `brief`, `files`, `acceptance`), and synthesize the returned results for the user.',
  ].join('\n');
}

export const useOrchestratorStore = create<OrchestratorStore>()((set, get) => ({
  configBySession: {},
  tasksBySession: {},
  pendingPermissions: {},
  injectedSnapshot: {},
  pendingDraftConfig: null,

  setPendingDraftConfig: (config) => set({ pendingDraftConfig: config }),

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
    const config = get().configBySession[sessionId] ?? EMPTY_CONFIG;
    if (!config.enabled || config.roles.length === 0) return text;
    const snapshot = JSON.stringify(config.roles);
    if (get().injectedSnapshot[sessionId] === snapshot) return text;
    set((s) => ({ injectedSnapshot: { ...s.injectedSnapshot, [sessionId]: snapshot } }));
    return `${buildOrchestratorPreamble(config.roles)}\n\n---\n\n${text}`;
  },
}));
