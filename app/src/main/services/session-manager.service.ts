import { randomUUID } from 'node:crypto';
import type {
  CliSession,
  CommandInfo,
  McpServerConfig,
  ModelInfo,
  PermissionDecision,
  SessionEnvelope,
  StartSessionRequest,
  UsageInfo,
} from '@luna/shared';
import type { AdapterRegistry } from './adapter-registry.service';

/** Owns the running CLI sessions and forwards their events, tagged with a local id. */
export class SessionManager {
  private readonly sessions = new Map<string, CliSession>();
  private readonly starting = new Set<string>();
  private readonly cancelled = new Set<string>();

  constructor(
    private readonly registry: AdapterRegistry,
    private readonly emit: (envelope: SessionEnvelope) => void,
    private readonly mcpFor: (cwd: string, localId: string) => McpServerConfig[] = () => [],
  ) {}

  async start(request: StartSessionRequest): Promise<{ localId: string }> {
    const localId = request.localId ?? randomUUID();
    if (this.sessions.has(localId) || this.starting.has(localId))
      throw new Error('Session already exists');
    this.starting.add(localId);
    try {
      const adapter = this.registry.get(request.cliId);
      const mcpServers = this.mcpFor(request.cwd, localId);
      const session = await adapter.startSession({
        cwd: request.cwd,
        ...(mcpServers.length > 0 && { mcpServers }),
        ...(request.permissionMode !== undefined && { permissionMode: request.permissionMode }),
        ...(request.resumeSessionId !== undefined && { resumeSessionId: request.resumeSessionId }),
      });
      if (this.cancelled.has(localId)) {
        session.close();
        throw new Error('Session was closed while starting');
      }
      this.sessions.set(localId, session);
      void this.pump(localId, session);
      return { localId };
    } finally {
      this.starting.delete(localId);
      this.cancelled.delete(localId);
    }
  }

  send(localId: string, text: string): void {
    this.require(localId).send(text);
  }

  respondToPermission(localId: string, requestId: string, decision: PermissionDecision): void {
    this.require(localId).respondToPermission(requestId, decision);
  }

  interrupt(localId: string): Promise<void> {
    return this.require(localId).interrupt();
  }

  setPermissionMode(localId: string, modeId: string): Promise<void> {
    return this.require(localId).setPermissionMode(modeId);
  }

  listCommands(localId: string): Promise<CommandInfo[]> {
    return this.require(localId).listCommands();
  }

  /** Lists a CLI's commands before any session exists (draft): a short-lived session is opened and closed. */
  async listCommandsFor(cliId: string, cwd: string): Promise<CommandInfo[]> {
    const session = await this.registry.get(cliId).startSession({ cwd });
    try {
      return await session.listCommands();
    } finally {
      session.close();
    }
  }

  /** Reads a CLI's plan usage through a short-lived session that is closed right after. */
  async usageFor(cliId: string, cwd: string): Promise<UsageInfo | null> {
    const session = await this.registry.get(cliId).startSession({ cwd });
    try {
      return await session.getUsage();
    } finally {
      session.close();
    }
  }

  listModels(localId: string): Promise<ModelInfo[]> {
    return this.require(localId).listModels();
  }

  /** Lists a CLI's models before any session exists (draft): a short-lived session is opened and closed. */
  async listModelsFor(cliId: string, cwd: string): Promise<ModelInfo[]> {
    const session = await this.registry.get(cliId).startSession({ cwd });
    try {
      return await session.listModels();
    } finally {
      session.close();
    }
  }

  setModel(localId: string, modelId: string): Promise<void> {
    return this.require(localId).setModel(modelId);
  }

  setEffort(localId: string, effortId: string): Promise<void> {
    return this.require(localId).setEffort(effortId);
  }

  close(localId: string): void {
    if (this.starting.has(localId)) this.cancelled.add(localId);
    const session = this.sessions.get(localId);
    if (!session) return;
    this.sessions.delete(localId);
    session.close();
  }

  closeAll(): void {
    for (const id of this.starting) this.cancelled.add(id);
    for (const id of [...this.sessions.keys()]) this.close(id);
  }

  private require(localId: string): CliSession {
    const session = this.sessions.get(localId);
    if (!session) throw new Error('Unknown session');
    return session;
  }

  private async pump(localId: string, session: CliSession): Promise<void> {
    try {
      for await (const event of session.events()) {
        if (this.sessions.get(localId) === session) this.emit({ localId, event });
      }
    } catch {
      if (this.sessions.get(localId) === session)
        this.emit({ localId, event: { type: 'error', message: 'Session stream failed.' } });
    } finally {
      if (this.sessions.get(localId) === session) this.sessions.delete(localId);
    }
  }
}
