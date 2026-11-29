/** A configured specialist role that the Maestro session can delegate tasks to. */
export interface OrchestratorRole {
  id: string;
  name: string;
  cliId: string;
  modelId: string | null;
  effortId?: string | null;
  permissionMode?: string | null;
  instructions?: string;
}

/** Per-session orchestrator configuration. */
export interface OrchestratorSessionConfig {
  enabled: boolean;
  roles: OrchestratorRole[];
}

export type OrchestratorTaskStatus = 'running' | 'completed' | 'failed';

/** Live record of one delegated subtask executed by a worker CLI session. */
export interface OrchestratorTaskRecord {
  id: string;
  parentSessionId: string;
  workerSessionId: string;
  roleId: string;
  roleName: string;
  cliId: string;
  modelId: string | null;
  title: string;
  brief: string;
  cwd: string;
  worktreePath?: string;
  status: OrchestratorTaskStatus;
  summary?: string;
  error?: string;
  startedAt: number;
  finishedAt?: number;
}

export interface OrchestratorConfigChangedEvent {
  sessionId: string;
  config: OrchestratorSessionConfig;
}
