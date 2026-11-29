import { randomUUID } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import type {
  ModelInfo,
  OrchestratorConfigChangedEvent,
  OrchestratorSessionConfig,
  OrchestratorTaskRecord,
  PermissionDecision,
} from '@luna/shared';
import type { AdapterRegistry } from './adapter-registry.service';
import type { GitService } from './git.service';
import type { SessionManager } from './session-manager.service';

export interface AskUserQuestionInput {
  question: string;
  header?: string;
  multiSelect?: boolean;
  options: Array<{ label: string; description?: string }>;
}

const AGENTS_CACHE_TTL_MS = 5 * 60 * 1000;
const MODEL_LIST_TIMEOUT_MS = 3500;

export interface AvailableAgentInfo {
  cliId: string;
  displayName: string;
  auth: string;
  models: ModelInfo[];
}

export interface DelegateTaskInput {
  roleId: string;
  title: string;
  brief: string;
  files?: string;
  acceptance?: string;
  worktree?: boolean;
}

const DEFAULT_CONFIG: OrchestratorSessionConfig = { enabled: false, roles: [] };

/**
 * Coordinates multi-agent delegation: stores per-session role configs, launches worker CLI
 * sessions inheriting the parent's permission mode, and collects their structured results.
 */
export class OrchestratorService {
  private readonly configs = new Map<string, OrchestratorSessionConfig>();
  private readonly tasks = new Map<string, OrchestratorTaskRecord[]>();
  private readonly workerIds = new Set<string>();
  private readonly agentsCache = new Map<
    string,
    { expiresAt: number; data: AvailableAgentInfo[] }
  >();
  private readonly inflightAgents = new Map<string, Promise<AvailableAgentInfo[]>>();

  constructor(
    private readonly sessions: SessionManager,
    private readonly git: GitService,
    private readonly onTaskChanged: (task: OrchestratorTaskRecord) => void = () => undefined,
    private readonly onConfigChanged: (event: OrchestratorConfigChangedEvent) => void = () =>
      undefined,
    private readonly registry?: AdapterRegistry,
  ) {}

  async listAvailableAgents(sessionId: string): Promise<AvailableAgentInfo[]> {
    if (!this.registry) return [];
    const cwd = this.sessions.getMeta(sessionId)?.cwd ?? process.cwd();
    const cached = this.agentsCache.get(cwd);
    if (cached && cached.expiresAt > Date.now()) return cached.data;

    const existing = this.inflightAgents.get(cwd);
    if (existing) return existing;

    const promise = this.fetchAvailableAgents(cwd).finally(() => {
      this.inflightAgents.delete(cwd);
    });
    this.inflightAgents.set(cwd, promise);
    return promise;
  }

  private async fetchAvailableAgents(cwd: string): Promise<AvailableAgentInfo[]> {
    if (!this.registry) return [];
    const clis = await this.registry.list();
    const installed = clis.filter((c) => c.detection.status === 'installed');
    const data = await Promise.all(
      installed.map(async (c) => {
        let models: ModelInfo[];
        try {
          models = await withTimeout(
            this.sessions.listModelsFor(c.id, cwd),
            MODEL_LIST_TIMEOUT_MS,
            [],
          );
        } catch {
          models = [];
        }
        return {
          cliId: c.id,
          displayName: c.displayName,
          auth: c.detection.status === 'installed' ? c.detection.auth : 'unknown',
          models,
        };
      }),
    );
    this.agentsCache.set(cwd, { expiresAt: Date.now() + AGENTS_CACHE_TTL_MS, data });
    return data;
  }

  async askUser(
    sessionId: string,
    questions: AskUserQuestionInput[],
  ): Promise<{ answered: boolean; answers: Record<string, string> }> {
    const requestId = `orch-q-${randomUUID()}`;
    return new Promise((resolve) => {
      this.sessions.registerCustomPermission(requestId, (decision: PermissionDecision) => {
        if (decision.behavior === 'deny') {
          resolve({ answered: false, answers: {} });
          return;
        }
        resolve({ answered: true, answers: decision.answers ?? {} });
      });
      this.sessions.emitLocalEvent(sessionId, {
        type: 'permission_request',
        request: {
          id: requestId,
          toolName: 'AskUserQuestion',
          input: { questions },
          canAlwaysAllow: false,
        },
      });
    });
  }

  isWorker(sessionId: string): boolean {
    return this.workerIds.has(sessionId);
  }

  getConfig(sessionId: string): OrchestratorSessionConfig {
    return this.configs.get(sessionId) ?? DEFAULT_CONFIG;
  }

  setConfig(sessionId: string, config: OrchestratorSessionConfig): void {
    const normalized: OrchestratorSessionConfig = {
      enabled: config.enabled,
      roles: config.roles.map((r) => ({ ...r })),
    };
    this.configs.set(sessionId, normalized);
    this.onConfigChanged({ sessionId, config: normalized });
    if (normalized.enabled && this.registry) {
      void this.listAvailableAgents(sessionId).catch(() => undefined);
    }
  }

  listTasks(sessionId: string): OrchestratorTaskRecord[] {
    return this.tasks.get(sessionId) ?? [];
  }

  /** Releases per-session orchestrator state when a parent session tab is closed. */
  clearSession(sessionId: string): void {
    this.configs.delete(sessionId);
    this.tasks.delete(sessionId);
  }

  async delegateTask(
    parentSessionId: string,
    input: DelegateTaskInput,
  ): Promise<OrchestratorTaskRecord> {
    const config = this.getConfig(parentSessionId);
    if (!config.enabled) {
      throw new Error('Orchestrator mode is not enabled for this session.');
    }
    const role = config.roles.find((r) => r.id === input.roleId);
    if (!role) {
      const available = config.roles.map((r) => `${r.id} (${r.name})`).join(', ') || 'none';
      throw new Error(`Unknown role "${input.roleId}". Available roles: ${available}.`);
    }
    const parentMeta = this.sessions.getMeta(parentSessionId);
    if (!parentMeta) {
      throw new Error('Parent session is not active.');
    }

    const taskId = randomUUID();
    const workerSessionId = `orch-${taskId}`;
    let targetCwd = parentMeta.cwd;
    let worktreePath: string | undefined;

    if (input.worktree) {
      const candidate = join(
        dirname(parentMeta.cwd),
        `${basename(parentMeta.cwd)}-orch-${taskId.slice(0, 6)}`,
      );
      const branch = `orch/${taskId.slice(0, 8)}`;
      const wt = await this.git.addWorktree(parentMeta.cwd, candidate, branch);
      if (wt.ok) {
        targetCwd = candidate;
        worktreePath = candidate;
      }
    }

    this.workerIds.add(workerSessionId);
    const record: OrchestratorTaskRecord = {
      id: taskId,
      parentSessionId,
      workerSessionId,
      roleId: role.id,
      roleName: role.name,
      cliId: role.cliId,
      modelId: role.modelId,
      title: input.title,
      brief: input.brief,
      cwd: targetCwd,
      ...(worktreePath !== undefined && { worktreePath }),
      status: 'running',
      startedAt: Date.now(),
    };

    const list = this.tasks.get(parentSessionId) ?? [];
    this.tasks.set(parentSessionId, [...list, record]);
    this.onTaskChanged(record);

    try {
      const permissionMode = this.resolvePermissionMode(
        role.cliId,
        role.permissionMode,
        parentMeta.permissionMode,
      );
      await this.sessions.start({
        localId: workerSessionId,
        cliId: role.cliId,
        cwd: targetCwd,
        ...(permissionMode !== undefined && { permissionMode }),
      });
      if (role.modelId) {
        await this.sessions.setModel(workerSessionId, role.modelId);
      }
      if (role.effortId) {
        await this.sessions.setEffort(workerSessionId, role.effortId);
      }

      const result = await this.runTurn(workerSessionId, buildWorkerPrompt(role, input));
      const completed: OrchestratorTaskRecord = {
        ...record,
        status: 'completed',
        summary: result.summary,
        finishedAt: Date.now(),
        ...(result.usedTokens !== undefined && { usedTokens: result.usedTokens }),
        ...(result.maxTokens !== undefined && { maxTokens: result.maxTokens }),
        ...(result.costUsd !== undefined && { costUsd: result.costUsd }),
        ...(result.durationMs !== undefined && { durationMs: result.durationMs }),
      };
      this.replaceTask(parentSessionId, completed);
      return completed;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const failed: OrchestratorTaskRecord = {
        ...record,
        status: 'failed',
        error: message,
        finishedAt: Date.now(),
      };
      this.replaceTask(parentSessionId, failed);
      return failed;
    } finally {
      // Always close the worker CLI process once its delegated turn finishes or fails.
      this.sessions.close(workerSessionId);
      this.workerIds.delete(workerSessionId);
    }
  }

  private resolvePermissionMode(
    cliId: string,
    roleMode: string | null | undefined,
    parentMode: string | undefined,
  ): string | undefined {
    const adapter = this.registry ? safeGetAdapter(this.registry, cliId) : undefined;
    if (!adapter) return roleMode ?? parentMode;
    const valid = new Set(adapter.permissionModes.map((m) => m.id));
    if (roleMode && valid.has(roleMode)) return roleMode;
    if (parentMode && valid.has(parentMode)) return parentMode;
    return undefined;
  }

  private replaceTask(parentSessionId: string, updated: OrchestratorTaskRecord): void {
    const list = this.tasks.get(parentSessionId) ?? [];
    this.tasks.set(
      parentSessionId,
      list.map((t) => (t.id === updated.id ? updated : t)),
    );
    this.onTaskChanged(updated);
  }

  private runTurn(
    workerSessionId: string,
    prompt: string,
  ): Promise<{
    summary: string;
    usedTokens?: number;
    maxTokens?: number;
    costUsd?: number;
    durationMs?: number;
  }> {
    return new Promise((resolve, reject) => {
      let buffer = '';
      let lastMessage = '';
      let usedTokens: number | undefined;
      let maxTokens: number | undefined;
      const unsubscribe = this.sessions.onEvent(({ localId, event }) => {
        if (localId !== workerSessionId) return;
        if (event.type === 'text_delta') {
          buffer += event.text;
        } else if (event.type === 'message') {
          lastMessage = event.text;
        } else if (event.type === 'context_usage') {
          usedTokens = event.usedTokens;
          maxTokens = event.maxTokens;
        } else if (event.type === 'turn_completed') {
          unsubscribe();
          const output = (buffer || lastMessage).trim();
          if (event.isError) reject(new Error(output || 'Worker turn failed.'));
          else
            resolve({
              summary: output || '(no text output)',
              ...(usedTokens !== undefined && { usedTokens }),
              ...(maxTokens !== undefined && { maxTokens }),
              ...(event.costUsd !== undefined && { costUsd: event.costUsd }),
              ...(event.durationMs !== undefined && { durationMs: event.durationMs }),
            });
        } else if (event.type === 'error') {
          unsubscribe();
          reject(new Error(event.message));
        }
      });
      try {
        this.sessions.send(workerSessionId, prompt);
      } catch (err) {
        unsubscribe();
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }
}

function buildWorkerPrompt(
  role: { name: string; instructions?: string },
  input: DelegateTaskInput,
): string {
  const parts = [
    `You are acting as the "${role.name}" specialist in a multi-agent workflow inside Luna.`,
    role.instructions ? `Role focus: ${role.instructions}` : '',
    `Task: ${input.title}`,
    `Brief:\n${input.brief}`,
    input.files ? `Relevant files:\n${input.files}` : '',
    input.acceptance ? `Acceptance criteria:\n${input.acceptance}` : '',
    'Available Luna tools when relevant to your task: use `luna-app-browser` (browser_navigate, browser_snapshot, browser_screenshot) to open and visually inspect web pages or localhost previews, and `luna-app-computer` (if enabled) when desktop/UI inspection is needed.',
    'Execute the task directly in this workspace and end with a concise summary of what you did, files changed or inspected, and any verification results.',
  ];
  return parts.filter(Boolean).join('\n\n');
}

function safeGetAdapter(registry: AdapterRegistry, cliId: string) {
  try {
    return registry.get(cliId);
  } catch {
    return undefined;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}
