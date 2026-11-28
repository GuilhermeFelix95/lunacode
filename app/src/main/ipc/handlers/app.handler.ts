import { IpcChannel } from '@luna/shared';
import type { AppInfoService } from '../../services/app-info.service';
import type { TrustedOrigins } from '../../security/trusted-origins';
import { handle } from '../registry';

export function registerAppHandlers(
  services: { appInfo: AppInfoService },
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.AppGetInfo, trusted, () => services.appInfo.getInfo());
}
