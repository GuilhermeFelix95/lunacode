import { join } from 'node:path';
import { BrowserWindow, Notification } from 'electron';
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
  handle(IpcChannel.AppNotify, trusted, ({ title, body }) => {
    const [win] = BrowserWindow.getAllWindows();
    if (win && !win.isFocused()) {
      win.flashFrame(true);
    }
    if (!Notification.isSupported()) return;
    const isDev = services.appInfo.getInfo().isDev;
    const icon = isDev
      ? join(__dirname, '../../resources/icon-dev.png')
      : join(process.resourcesPath, 'icon.png');
    const toast = new Notification({ title, body, silent: true, icon });
    toast.on('click', () => {
      const [target] = BrowserWindow.getAllWindows();
      if (!target) return;
      if (target.isMinimized()) target.restore();
      target.focus();
    });
    toast.show();
  });
}
