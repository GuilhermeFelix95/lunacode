import { IpcChannel } from '@luna/shared';
import { handle } from '../registry';
import type { TrustedOrigins } from '../../security/trusted-origins';
import type { IpcServices } from '../index';

export function registerOrchestratorHandlers(
  { orchestrator }: IpcServices,
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.OrchestratorGetConfig, trusted, ({ sessionId }) =>
    orchestrator.getConfig(sessionId),
  );
  handle(IpcChannel.OrchestratorSetConfig, trusted, ({ sessionId, config }) =>
    orchestrator.setConfig(sessionId, config),
  );
  handle(IpcChannel.OrchestratorListTasks, trusted, ({ sessionId }) =>
    orchestrator.listTasks(sessionId),
  );
}
