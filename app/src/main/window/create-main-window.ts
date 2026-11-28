import { join } from 'node:path';
import { BrowserWindow } from 'electron';
import { applyNavigationGuards } from '../security/navigation-guard';
import type { TrustedOrigins } from '../security/trusted-origins';
import { secureWebPreferences } from '../security/web-preferences';

export interface MainWindowOptions {
  trustedOrigins: TrustedOrigins;
}

export function createMainWindow({ trustedOrigins }: MainWindowOptions): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: 'Luna',
    webPreferences: secureWebPreferences(join(__dirname, '../preload/index.js')),
  });

  applyNavigationGuards(win.webContents, trustedOrigins);
  win.once('ready-to-show', () => win.show());

  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devServerUrl) void win.loadURL(devServerUrl);
  else void win.loadFile(join(__dirname, '../renderer/index.html'));

  return win;
}
