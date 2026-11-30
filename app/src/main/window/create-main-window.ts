import { join } from 'node:path';
import { BrowserWindow, nativeImage } from 'electron';
import { applyNavigationGuards } from '../security/navigation-guard';
import type { TrustedOrigins } from '../security/trusted-origins';
import { secureWebPreferences } from '../security/web-preferences';

/** Height of the top bar the window controls are drawn over. */
export const TITLE_BAR_HEIGHT = 40;

export interface MainWindowOptions {
  trustedOrigins: TrustedOrigins;
  /** Uses the icon with the DEV sticker. */
  isDev: boolean;
}

function resolveWindowIcon(isDev: boolean): Electron.NativeImage | undefined {
  const ext = process.platform === 'win32' ? 'ico' : 'png';
  const file = isDev ? `icon-dev.${ext}` : `icon.${ext}`;
  const iconPath = isDev
    ? join(__dirname, '../../resources', file)
    : join(process.resourcesPath, file);
  const icon = nativeImage.createFromPath(iconPath);
  return icon.isEmpty() ? undefined : icon;
}

export function createMainWindow({ trustedOrigins, isDev }: MainWindowOptions): BrowserWindow {
  const icon = resolveWindowIcon(isDev);
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: 'Luna',
    ...(icon && { icon }),
    titleBarStyle: 'hidden',
    // Colors are replaced by the renderer as soon as the theme is applied.
    titleBarOverlay: { color: '#00000000', symbolColor: '#808080', height: TITLE_BAR_HEIGHT },
    webPreferences: secureWebPreferences(join(__dirname, '../preload/index.js')),
  });

  if (icon && process.platform === 'win32') {
    win.setIcon(icon);
  }

  applyNavigationGuards(win.webContents, trustedOrigins);
  win.once('ready-to-show', () => win.show());

  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devServerUrl) void win.loadURL(devServerUrl);
  else void win.loadFile(join(__dirname, '../renderer/index.html'));

  return win;
}
