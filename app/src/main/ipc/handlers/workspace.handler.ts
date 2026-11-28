import { IpcChannel } from '@luna/shared';
import type { WorkspaceService } from '../../services/workspace.service';
import type { TrustedOrigins } from '../../security/trusted-origins';
import { handle } from '../registry';

export function registerWorkspaceHandlers(
  services: { workspace: WorkspaceService },
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.WorkspaceDefaultFolder, trusted, () => services.workspace.defaultFolder());
}
