import { IpcChannel } from '@luna/shared';
import type { UpdaterService } from '../../services/updater.service';
import type { TrustedOrigins } from '../../security/trusted-origins';
import { handle } from '../registry';

export function registerUpdaterHandlers(
  services: { updater: UpdaterService },
  trusted: TrustedOrigins,
): void {
  const { updater } = services;
  handle(IpcChannel.UpdaterGetState, trusted, () => updater.getState());
  handle(IpcChannel.UpdaterCheck, trusted, () => updater.check());
  handle(IpcChannel.UpdaterDownload, trusted, () => updater.download());
  handle(IpcChannel.UpdaterInstall, trusted, () => updater.install());
  handle(IpcChannel.UpdaterOpenRelease, trusted, () => updater.openRelease());
}
