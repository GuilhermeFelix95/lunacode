import { IpcChannel } from '@luna/shared';
import type { TrustedOrigins } from '../../security/trusted-origins';
import type { IpcServices } from '..';
import { handle } from '../registry';

export function registerVisualsHandlers(
  { visuals, visualsServer }: IpcServices,
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.VisualsList, trusted, ({ sessionId }) => visuals.list(sessionId));
  handle(IpcChannel.VisualsGet, trusted, ({ sessionId, id }) => visuals.get(sessionId, id));
  handle(IpcChannel.VisualsRemove, trusted, ({ sessionId, id }) => visuals.remove(sessionId, id));
  handle(IpcChannel.VisualsViewUrl, trusted, ({ sessionId, id }) =>
    visualsServer.viewUrl(sessionId, id),
  );
}
