import { randomUUID } from 'node:crypto';
import type {
  CliSession,
  ModelInfo,
  PermissionDecision,
  SessionEnvelope,
  StartSessionRequest,
} from '@luna/shared';
import type { AdapterRegistry } from './adapter-registry.service';

/** Owns the running CLI sessions and forwards their events, tagged with a local id. */
export class SessionManager {
  private readonly sessions = new Map<string, CliSession>();

  constructor(
    private readonly registry: AdapterRegistry,
    private readonly emit: (envelope: SessionEnvelope) => void,
  ) {}

  async start(request: StartSessionRequest): Promise<{ localId: string }> {
    const adapter = this.registry.get(request.cliId);
    const session = await adapter.startSession({
      cwd: request.cwd,
      ...(request.permissionMode !== undefined && { permissionMode: request.permissionMode }),
    });
    const localId = randomUUID();
    this.sessions.set(localId, session);
    void this.pump(localId, session);
    return { localId };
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

  listModels(localId: string): Promise<ModelInfo[]> {
    return this.require(localId).listModels();
  }

  setModel(localId: string, modelId: string): Promise<void> {
    return this.require(localId).setModel(modelId);
  }

  setEffort(localId: string, effortId: string): Promise<void> {
    return this.require(localId).setEffort(effortId);
  }

  close(localId: string): void {
    const session = this.sessions.get(localId);
    if (!session) return;
    this.sessions.delete(localId);
    session.close();
  }

  closeAll(): void {
    for (const id of [...this.sessions.keys()]) this.close(id);
  }

  private require(localId: string): CliSession {
    const session = this.sessions.get(localId);
    if (!session) throw new Error('Unknown session');
    return session;
  }

  private async pump(localId: string, session: CliSession): Promise<void> {
    try {
      for await (const event of session.events()) this.emit({ localId, event });
    } catch {
      this.emit({ localId, event: { type: 'error', message: 'Session stream failed.' } });
    } finally {
      this.sessions.delete(localId);
    }
  }
}
