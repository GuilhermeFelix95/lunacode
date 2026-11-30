import { randomUUID } from 'node:crypto';
import type {
  CliSession,
  ImageAttachment,
  CommandInfo,
  McpServerConfig,
  ModelInfo,
  PermissionDecision,
  SessionEnvelope,
  SessionEvent,
  StartSessionRequest,
  UsageInfo,
} from '@luna/shared';
import type { AdapterRegistry } from './adapter-registry.service';

export interface SessionMeta {
  cliId: string;
  cwd: string;
  permissionMode?: string;
}

/** Owns the running CLI sessions and forwards their events, tagged with a local id. */
export class SessionManager {
  private readonly sessions = new Map<string, CliSession>();
  private readonly meta = new Map<string, SessionMeta>();
  private readonly listeners = new Set<(envelope: SessionEnvelope) => void>();
  private readonly customPermissions = new Map<string, (decision: PermissionDecision) => void>();
  private readonly starting = new Set<string>();
  private readonly cancelled = new Set<string>();

  constructor(
    private readonly registry: AdapterRegistry,
    private readonly emit: (envelope: SessionEnvelope) => void,
    private readonly mcpFor: (cwd: string, localId: string) => McpServerConfig[] = () => [],
  ) {}

  getMeta(localId: string): SessionMeta | undefined {
    return this.meta.get(localId);
  }

  onEvent(listener: (envelope: SessionEnvelope) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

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
      this.meta.set(localId, {
        cliId: request.cliId,
        cwd: request.cwd,
        ...(request.permissionMode !== undefined && { permissionMode: request.permissionMode }),
      });
      void this.pump(localId, session);
      return { localId };
    } finally {
      this.starting.delete(localId);
      this.cancelled.delete(localId);
    }
  }

  send(localId: string, text: string, images?: ImageAttachment[]): void {
    if (
      images?.some(
        (image) =>
          !['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(image.mimeType) ||
          typeof image.data !== 'string' ||
          image.data.length > 14_000_000 ||
          !/^[A-Za-z0-9+/]*={0,2}$/.test(image.data),
      )
    )
      throw new Error('Invalid image attachment');
    if (images?.length) this.require(localId).send(text, images);
    else this.require(localId).send(text);
  }

  emitLocalEvent(localId: string, event: SessionEvent): void {
    this.dispatch({ localId, event });
  }

  registerCustomPermission(
    requestId: string,
    handler: (decision: PermissionDecision) => void,
  ): void {
    this.customPermissions.set(requestId, handler);
  }

  respondToPermission(localId: string, requestId: string, decision: PermissionDecision): void {
    const custom = this.customPermissions.get(requestId);
    if (custom) {
      this.customPermissions.delete(requestId);
      custom(decision);
      return;
    }
    this.require(localId).respondToPermission(requestId, decision);
  }

  interrupt(localId: string): Promise<void> {
    return this.require(localId).interrupt();
  }

  async setPermissionMode(localId: string, modeId: string): Promise<void> {
    await this.require(localId).setPermissionMode(modeId);
    const current = this.meta.get(localId);
    if (current) current.permissionMode = modeId;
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
    this.meta.delete(localId);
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

  private dispatch(envelope: SessionEnvelope): void {
    this.emit(envelope);
    for (const listener of this.listeners) listener(envelope);
  }

  private async pump(localId: string, session: CliSession): Promise<void> {
    try {
      for await (const event of session.events()) {
        if (this.sessions.get(localId) === session) this.dispatch({ localId, event });
      }
    } catch {
      if (this.sessions.get(localId) === session)
        this.dispatch({ localId, event: { type: 'error', message: 'Session stream failed.' } });
    } finally {
      if (this.sessions.get(localId) === session) {
        this.sessions.delete(localId);
        this.meta.delete(localId);
      }
    }
  }
}
