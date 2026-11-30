import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { BrowserWindow, nativeImage } from 'electron';
import { applyNavigationGuards } from '../security/navigation-guard';
import type { TrustedOrigins } from '../security/trusted-origins';
import { secureWebPreferences } from '../security/web-preferences';

/** Height of the top bar the window controls are drawn over. */
export const TITLE_BAR_HEIGHT = 40;
export const WINDOWS_APP_ID = 'dev.lunacode.desktop';

export interface MainWindowOptions {
  trustedOrigins: TrustedOrigins;
  /** Uses the icon with the DEV sticker. */
  isDev: boolean;
}

function resolveWindowIconPath(isDev: boolean): string | undefined {
  const ext = process.platform === 'win32' ? 'ico' : 'png';
  const file = isDev ? `icon-dev.${ext}` : `icon.${ext}`;
  const iconPath = isDev
    ? join(__dirname, '../../resources', file)
    : join(process.resourcesPath, file);
  return existsSync(iconPath) ? iconPath : undefined;
}

export function createMainWindow({ trustedOrigins, isDev }: MainWindowOptions): BrowserWindow {
  const iconPath = resolveWindowIconPath(isDev);
  const nativeIcon = iconPath ? nativeImage.createFromPath(iconPath) : undefined;
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: 'Luna',
    ...(iconPath && { icon: process.platform === 'win32' ? iconPath : nativeIcon }),
    titleBarStyle: 'hidden',
    // Colors are replaced by the renderer as soon as the theme is applied.
    titleBarOverlay: { color: '#00000000', symbolColor: '#808080', height: TITLE_BAR_HEIGHT },
    webPreferences: secureWebPreferences(join(__dirname, '../preload/index.js')),
  });

  if (process.platform === 'win32' && iconPath) {
    win.setAppDetails({
      appId: isDev ? 'dev.lunacode.app.dev' : WINDOWS_APP_ID,
      appIconPath: iconPath,
      appIconIndex: 0,
    });
  }

  applyNavigationGuards(win.webContents, trustedOrigins);
  win.once('ready-to-show', () => {
    if (nativeIcon && !nativeIcon.isEmpty() && process.platform === 'win32') {
      win.setIcon(nativeIcon);
    }
    win.show();
  });

  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devServerUrl) void win.loadURL(devServerUrl);
  else void win.loadFile(join(__dirname, '../renderer/index.html'));

  return win;
}
