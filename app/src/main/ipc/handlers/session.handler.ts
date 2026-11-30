import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IpcChannel } from '@luna/shared';
import type { ComputerControl } from '../../services/computer-control.service';
import type { OrchestratorService } from '../../services/orchestrator.service';
import type { SessionManager } from '../../services/session-manager.service';
import type { TrustedOrigins } from '../../security/trusted-origins';
import { handle } from '../registry';

export function registerSessionHandlers(
  services: {
    sessions: SessionManager;
    computerControl: ComputerControl;
    orchestrator: OrchestratorService;
  },
  trusted: TrustedOrigins,
): void {
  const { sessions, computerControl, orchestrator } = services;
  handle(IpcChannel.SessionStart, trusted, (req) => sessions.start(req));
  handle(IpcChannel.SessionWarm, trusted, (req) => sessions.warm(req));
  handle(IpcChannel.SessionSend, trusted, (req) => {
    // A new message from the user ends a stop: they are back in charge of what the agent may do.
    computerControl.resume();
    sessions.send(req.localId, req.text, req.images);
  });
  handle(IpcChannel.SessionRespondPermission, trusted, (req) =>
    sessions.respondToPermission(req.localId, req.requestId, req.decision),
  );
  handle(IpcChannel.SessionInterrupt, trusted, (req) => sessions.interrupt(req.localId));
  handle(IpcChannel.SessionSetPermissionMode, trusted, (req) =>
    sessions.setPermissionMode(req.localId, req.modeId),
  );
  handle(IpcChannel.SessionSetEffort, trusted, (req) =>
    sessions.setEffort(req.localId, req.effortId),
  );
  handle(IpcChannel.SessionListCommands, trusted, (req) => sessions.listCommands(req.localId));
  handle(IpcChannel.SessionListCommandsFor, trusted, (req) =>
    sessions.listCommandsFor(req.cliId, req.cwd),
  );
  handle(IpcChannel.SessionUsageFor, trusted, (req) => sessions.usageFor(req.cliId, req.cwd));
  handle(IpcChannel.SessionListModels, trusted, (req) => sessions.listModels(req.localId));
  handle(IpcChannel.SessionListModelsFor, trusted, (req) =>
    sessions.listModelsFor(req.cliId, req.cwd),
  );
  handle(IpcChannel.SessionSetModel, trusted, (req) => sessions.setModel(req.localId, req.modelId));
  handle(IpcChannel.SessionSaveHandoffTranscript, trusted, async (req) => {
    const dir = join(tmpdir(), 'luna-handoffs');
    await mkdir(dir, { recursive: true });
    const path = join(dir, `handoff-${Date.now()}-${randomUUID().slice(0, 8)}.md`);
    await writeFile(path, req.content, 'utf8');
    return { path };
  });
  handle(IpcChannel.SessionClose, trusted, (req) => {
    sessions.close(req.localId);
    orchestrator.clearSession(req.localId);
  });
}
