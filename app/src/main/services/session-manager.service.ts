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

const METADATA_TTL_MS = 5 * 60_000;

interface SpareSession {
  localId: string;
  cliId: string;
  cwd: string;
  permissionMode?: string;
  session: CliSession;
}

/** Owns the running CLI sessions and forwards their events, tagged with a local id. */
export class SessionManager {
  private readonly sessions = new Map<string, CliSession>();
  private readonly meta = new Map<string, SessionMeta>();
  private readonly spares = new Map<string, SpareSession>();
  private readonly warming = new Set<string>();
  private readonly listeners = new Set<(envelope: SessionEnvelope) => void>();
  private readonly customPermissions = new Map<string, (decision: PermissionDecision) => void>();
  private readonly starting = new Set<string>();
  private readonly cancelled = new Set<string>();
  private readonly modelsCache = new Map<string, { value: ModelInfo[]; at: number }>();
  private readonly commandsCache = new Map<string, { value: CommandInfo[]; at: number }>();
  private readonly usageCache = new Map<string, { value: UsageInfo | null; at: number }>();
  private readonly pendingModels = new Map<string, Promise<ModelInfo[]>>();
  private readonly pendingCommands = new Map<string, Promise<CommandInfo[]>>();
  private readonly pendingUsage = new Map<string, Promise<UsageInfo | null>>();
  private closed = false;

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

  /** Pre-warms a spare CLI session in the background so the first send starts immediately. */
  warm(request: StartSessionRequest): void {
    if (this.closed || request.resumeSessionId) return;
    const key = `${request.cliId}\0${request.cwd}`;
    if (this.spares.has(key) || this.warming.has(key)) return;
    const localId = request.localId ?? randomUUID();
    this.warming.add(key);
    void this.warmInBackground(key, localId, request);
  }

  private async warmInBackground(
    key: string,
    localId: string,
    request: StartSessionRequest,
  ): Promise<void> {
    try {
      const adapter = this.registry.get(request.cliId);
      const mcpServers = this.mcpFor(request.cwd, localId);
      const session = await adapter.startSession({
        cwd: request.cwd,
        ...(mcpServers.length > 0 && { mcpServers }),
        ...(request.permissionMode !== undefined && { permissionMode: request.permissionMode }),
      });
      if (this.closed || this.cancelled.has(localId) || this.spares.has(key)) {
        session.close();
        return;
      }
      this.spares.set(key, {
        localId,
        cliId: request.cliId,
        cwd: request.cwd,
        ...(request.permissionMode !== undefined && { permissionMode: request.permissionMode }),
        session,
      });
    } catch {
      // Warmup is best-effort; explicit start() handles errors normally.
    } finally {
      this.warming.delete(key);
      this.cancelled.delete(localId);
    }
  }

  async start(request: StartSessionRequest): Promise<{ localId: string }> {
    const localId = request.localId ?? randomUUID();
    if (this.sessions.has(localId) || this.starting.has(localId))
      throw new Error('Session already exists');
    if (!request.resumeSessionId) {
      const key = `${request.cliId}\0${request.cwd}`;
      const spare = this.spares.get(key);
      if (spare) {
        this.spares.delete(key);
        if (
          (!request.localId || spare.localId === request.localId) &&
          spare.permissionMode === request.permissionMode
        ) {
          const claimedId = request.localId ?? spare.localId;
          this.sessions.set(claimedId, spare.session);
          this.meta.set(claimedId, {
            cliId: request.cliId,
            cwd: request.cwd,
            ...(request.permissionMode !== undefined && { permissionMode: request.permissionMode }),
          });
          void this.pump(claimedId, spare.session);
          return { localId: claimedId };
        }
        spare.session.close();
      }
    }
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

  /** Lists a CLI's commands, reusing a live/warm session or caching a short-lived probe. */
  listCommandsFor(cliId: string, cwd: string): Promise<CommandInfo[]> {
    const key = `${cliId}\0${cwd}`;
    return this.cachedOrFetch(key, this.commandsCache, this.pendingCommands, async () => {
      const live = this.findLiveSession(cliId, cwd);
      if (live) return live.listCommands();
      const session = await this.registry.get(cliId).startSession({ cwd });
      try {
        return await session.listCommands();
      } finally {
        session.close();
      }
    });
  }

  /** Reads a CLI's plan usage, reusing a live/warm session or caching a short-lived probe. */
  usageFor(cliId: string, cwd: string): Promise<UsageInfo | null> {
    const key = `${cliId}\0${cwd}`;
    return this.cachedOrFetch(key, this.usageCache, this.pendingUsage, async () => {
      const live = this.findLiveSession(cliId, cwd);
      if (live) return live.getUsage();
      const session = await this.registry.get(cliId).startSession({ cwd });
      try {
        return await session.getUsage();
      } finally {
        session.close();
      }
    });
  }

  listModels(localId: string): Promise<ModelInfo[]> {
    return this.require(localId).listModels();
  }

  /** Lists a CLI's models, reusing a live/warm session or caching a short-lived probe. */
  listModelsFor(cliId: string, cwd: string): Promise<ModelInfo[]> {
    const key = `${cliId}\0${cwd}`;
    return this.cachedOrFetch(key, this.modelsCache, this.pendingModels, async () => {
      const live = this.findLiveSession(cliId, cwd);
      if (live) return live.listModels();
      const session = await this.registry.get(cliId).startSession({ cwd });
      try {
        return await session.listModels();
      } finally {
        session.close();
      }
    });
  }

  private findLiveSession(cliId: string, cwd: string): CliSession | undefined {
    for (const [id, m] of this.meta) {
      if (m.cliId === cliId && m.cwd === cwd) {
        const session = this.sessions.get(id);
        if (session) return session;
      }
    }
    return this.spares.get(`${cliId}\0${cwd}`)?.session;
  }

  private async cachedOrFetch<T>(
    key: string,
    cache: Map<string, { value: T; at: number }>,
    pending: Map<string, Promise<T>>,
    fetcher: () => Promise<T>,
  ): Promise<T> {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < METADATA_TTL_MS) return hit.value;
    const inflight = pending.get(key);
    if (inflight) return inflight;
    const promise = fetcher()
      .then((value) => {
        cache.set(key, { value, at: Date.now() });
        return value;
      })
      .finally(() => {
        pending.delete(key);
      });
    pending.set(key, promise);
    return promise;
  }

  setModel(localId: string, modelId: string): Promise<void> {
    return this.require(localId).setModel(modelId);
  }

  setEffort(localId: string, effortId: string): Promise<void> {
    return this.require(localId).setEffort(effortId);
  }

  close(localId: string): void {
    if (this.starting.has(localId)) this.cancelled.add(localId);
    for (const [key, spare] of this.spares) {
      if (spare.localId === localId) {
        this.spares.delete(key);
        spare.session.close();
      }
    }
    const session = this.sessions.get(localId);
    if (!session) return;
    this.sessions.delete(localId);
    this.meta.delete(localId);
    session.close();
  }

  closeAll(): void {
    this.closed = true;
    for (const id of this.starting) this.cancelled.add(id);
    for (const spare of this.spares.values()) spare.session.close();
    this.spares.clear();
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
