import { create } from 'zustand';
import type {
  ModelInfo,
  OrchestratorRole,
  OrchestratorSessionConfig,
  OrchestratorTaskRecord,
  PermissionRequest,
} from '@luna/shared';
import { luna } from '../../ipc/luna';

const EMPTY_CONFIG: OrchestratorSessionConfig = { enabled: false, roles: [] };
const EMPTY_TASKS: OrchestratorTaskRecord[] = [];
const STORAGE_KEY = 'luna-orchestrator-last';
const PROFILES_KEY = 'luna-orchestrator-profiles';

export interface RolePresetDef {
  id: string;
  labelKey: string;
  defaultCliId: string;
  instructions: string;
}

export const ORCHESTRATOR_ROLE_PRESETS: RolePresetDef[] = [
  {
    id: 'planner',
    labelKey: 'orchestrator.presets.planner',
    defaultCliId: 'antigravity',
    instructions: 'Analyze the codebase and produce a concise, step-by-step plan.',
  },
  {
    id: 'executor',
    labelKey: 'orchestrator.presets.executor',
    defaultCliId: 'claude-code',
    instructions: 'Implement the planned changes cleanly in the repository.',
  },
  {
    id: 'reviewer',
    labelKey: 'orchestrator.presets.reviewer',
    defaultCliId: 'codex',
    instructions: 'Review the diff for bugs, regressions, and edge cases.',
  },
  {
    id: 'qa',
    labelKey: 'orchestrator.presets.qa',
    defaultCliId: 'codex',
    instructions: 'Write and run automated tests, validate edge cases and regressions.',
  },
  {
    id: 'web-research',
    labelKey: 'orchestrator.presets.webResearch',
    defaultCliId: 'antigravity',
    instructions: 'Research official docs, APIs, and best practices on the web and cite sources.',
  },
  {
    id: 'bugfix',
    labelKey: 'orchestrator.presets.bugfix',
    defaultCliId: 'codex',
    instructions: 'Reproduce bugs, identify root causes, and apply minimal targeted fixes.',
  },
  {
    id: 'frontend',
    labelKey: 'orchestrator.presets.frontend',
    defaultCliId: 'claude-code',
    instructions: 'Handle UI components, CSS Modules, accessibility, and frontend state.',
  },
  {
    id: 'backend',
    labelKey: 'orchestrator.presets.backend',
    defaultCliId: 'codex',
    instructions: 'Handle services, IPC contracts, adapters, and server-side logic.',
  },
  {
    id: 'architecture',
    labelKey: 'orchestrator.presets.architecture',
    defaultCliId: 'antigravity',
    instructions: 'Design system architecture, trade-offs, and technical documentation.',
  },
];

export interface SavedOrchestratorSetup {
  maestroCliId: string;
  maestroModelId: string | null;
  maestroEffortId: string | null;
  maestroPermissionMode?: string | null;
  roles: OrchestratorRole[];
}

export interface SavedOrchestratorProfile {
  id: string;
  name: string;
  setup: SavedOrchestratorSetup;
}

function loadProfiles(): SavedOrchestratorProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedOrchestratorProfile[]) : [];
  } catch {
    return [];
  }
}

function persistProfiles(profiles: SavedOrchestratorProfile[]): void {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

function loadSavedSetup(): SavedOrchestratorSetup | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedOrchestratorSetup>;
    if (typeof parsed.maestroCliId !== 'string' || !Array.isArray(parsed.roles)) return null;
    return {
      maestroCliId: parsed.maestroCliId,
      maestroModelId: typeof parsed.maestroModelId === 'string' ? parsed.maestroModelId : null,
      maestroEffortId: typeof parsed.maestroEffortId === 'string' ? parsed.maestroEffortId : null,
      maestroPermissionMode:
        typeof parsed.maestroPermissionMode === 'string' ? parsed.maestroPermissionMode : null,
      roles: parsed.roles,
    };
  } catch {
    return null;
  }
}

function persistSavedSetup(setup: SavedOrchestratorSetup): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(setup));
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

interface OrchestratorStore {
  configBySession: Record<string, OrchestratorSessionConfig>;
  tasksBySession: Record<string, OrchestratorTaskRecord[]>;
  pendingPermissions: Record<string, PermissionRequest[]>;
  injectedSnapshot: Record<string, string>;
  modelsByCli: Record<string, ModelInfo[]>;
  loadingModels: Record<string, boolean>;
  lastSetup: SavedOrchestratorSetup | null;
  profiles: SavedOrchestratorProfile[];
  saveLastSetup(setup: SavedOrchestratorSetup): void;
  saveProfile(name: string, setup: SavedOrchestratorSetup): SavedOrchestratorProfile;
  deleteProfile(id: string): void;
  preloadModels(cliId: string, cwd: string): Promise<ModelInfo[]>;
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
      `- ${r.id} (${r.name}): cli=${r.cliId}, model=${r.modelId ?? 'default'}${r.effortId ? `, effort=${r.effortId}` : ''}${r.instructions ? ` — ${r.instructions}` : ''}`,
  );
  return [
    '[Luna Orchestrator Active]',
    'You are the Maestro for this session. You have MCP tools `list_available_agents`, `configure_roles`, `list_roles`, and `delegate_task` from `luna-orchestrator`.',
    roles.length > 0
      ? 'Configured specialist roles:\n' + lines.join('\n')
      : 'No specialist roles are configured yet. If the user asks to configure roles in chat, call `list_available_agents` and `configure_roles`.',
    'Smart on-demand delegation rules (STRICT):',
    '1. Configured roles are a toolbox, NOT a mandatory checklist. Never invoke a role just because it is active.',
    '2. Only delegate to a role when the current task genuinely triggers its specialty (for example: only call `bugfix` if a real bug, error, or review issue is discovered; only call `web-research` if up-to-date external docs are needed; skip `planner`/`reviewer`/`qa` for simple questions or trivial edits and answer directly when appropriate).',
    '3. When a reviewer or QA specialist reports real issues, delegate the targeted fix to the right builder/bugfix role with the exact findings.',
    '4. Use `delegate_task` with a focused brief (`title`, `brief`, `files`, `acceptance`, and `worktree: true` only for parallel conflicting edits) and synthesize results concisely.',
    'Luna built-in tools (Browser & Computer Use):',
    '- You and your workers have `luna-app-browser` (browser_navigate, browser_snapshot, browser_screenshot). Whenever you build or edit a web page / UI or the user asks to preview/check a page, proactively serve it on localhost (if static HTML) and open + inspect it via `luna-app-browser` so it opens automatically in Luna.',
    '- When Computer Use (`luna-app-computer`) is enabled in Luna Plugins and visual/desktop verification or interaction is needed beyond the browser, use it proactively (or delegate to a specialist to verify).',
    'If the user asks to add, remove, or change any role/CLI/model/effort in chat, update it immediately using `configure_roles`.',
  ].join('\n');
}

const inflightModelLoads = new Map<string, Promise<ModelInfo[]>>();

export const useOrchestratorStore = create<OrchestratorStore>()((set, get) => ({
  configBySession: {},
  tasksBySession: {},
  pendingPermissions: {},
  injectedSnapshot: {},
  modelsByCli: {},
  loadingModels: {},
  lastSetup: loadSavedSetup(),
  profiles: loadProfiles(),

  saveLastSetup: (setup) => {
    persistSavedSetup(setup);
    set({ lastSetup: setup });
  },

  saveProfile: (name, setup) => {
    const trimmed = name.trim();
    const current = get().profiles;
    const existing = current.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
    const entry: SavedOrchestratorProfile = existing
      ? { ...existing, name: trimmed, setup }
      : { id: `prof-${Date.now().toString(36)}`, name: trimmed, setup };
    const next = existing
      ? current.map((p) => (p.id === existing.id ? entry : p))
      : [...current, entry];
    persistProfiles(next);
    set({ profiles: next });
    return entry;
  },

  deleteProfile: (id) => {
    const next = get().profiles.filter((p) => p.id !== id);
    persistProfiles(next);
    set({ profiles: next });
  },

  preloadModels: async (cliId, cwd) => {
    const cached = get().modelsByCli[cliId];
    if (cached !== undefined) return cached;
    const inflight = inflightModelLoads.get(cliId);
    if (inflight) return inflight;

    set((s) => ({ loadingModels: { ...s.loadingModels, [cliId]: true } }));
    const promise = luna.session
      .listModelsFor(cliId, cwd)
      .catch(() => [] as ModelInfo[])
      .then((list) => {
        set((s) => ({
          modelsByCli: { ...s.modelsByCli, [cliId]: list },
          loadingModels: { ...s.loadingModels, [cliId]: false },
        }));
        return list;
      })
      .finally(() => {
        inflightModelLoads.delete(cliId);
      });
    inflightModelLoads.set(cliId, promise);
    return promise;
  },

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
    const config = get().configBySession[sessionId] ?? EMPTY_CONFIG;
    if (!config.enabled) return text;
    const snapshot = JSON.stringify(config.roles);
    if (get().injectedSnapshot[sessionId] === snapshot) return text;
    set((s) => ({ injectedSnapshot: { ...s.injectedSnapshot, [sessionId]: snapshot } }));
    return `${buildOrchestratorPreamble(config.roles)}\n\n---\n\n${text}`;
  },
}));
