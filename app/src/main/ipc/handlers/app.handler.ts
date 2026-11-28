import { BrowserWindow } from 'electron';
import { IpcChannel } from '@luna/shared';
import type { AppInfoService } from '../../services/app-info.service';
import type { TrustedOrigins } from '../../security/trusted-origins';
import { TITLE_BAR_HEIGHT } from '../../window/create-main-window';
import { handle } from '../registry';

export function registerAppHandlers(
  services: { appInfo: AppInfoService },
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.AppGetInfo, trusted, () => services.appInfo.getInfo());
  handle(IpcChannel.AppSetTitleBar, trusted, ({ color, symbolColor }) => {
    if (process.platform === 'darwin') return;
    for (const win of BrowserWindow.getAllWindows())
      win.setTitleBarOverlay({ color, symbolColor, height: TITLE_BAR_HEIGHT });
  });
}
