import { app, BrowserWindow } from 'electron';
import { registerIpcHandlers } from './ipc';
import { AppInfoService } from './services/app-info.service';
import { applyCsp } from './security/csp';
import { createTrustedOrigins } from './security/trusted-origins';
import { createMainWindow } from './window/create-main-window';

/** Composition root: builds services, wires IPC and opens the first window. */
export async function bootstrap(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }

  await app.whenReady();

  const isDev = !app.isPackaged;
  const trustedOrigins = createTrustedOrigins({
    devServerUrl: process.env['ELECTRON_RENDERER_URL'],
  });

  applyCsp({ isDev });

  const appInfo = new AppInfoService({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
  });
  registerIpcHandlers({ appInfo }, trustedOrigins);

  const open = (): BrowserWindow => createMainWindow({ trustedOrigins });
  open();

  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) open();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
