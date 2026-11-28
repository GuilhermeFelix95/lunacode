import { app, BrowserWindow } from 'electron';
import { createClaudeCodeAdapter } from '@luna/adapter-claude-code';
import { IpcEvent } from '@luna/shared';
import { registerIpcHandlers } from './ipc';
import { AdapterRegistry } from './services/adapter-registry.service';
import { AppInfoService } from './services/app-info.service';
import { GitService } from './services/git.service';
import { FileService } from './services/file.service';
import { PluginService } from './services/plugin.service';
import { SessionManager } from './services/session-manager.service';
import { WorkspaceService } from './services/workspace.service';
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
  const registry = new AdapterRegistry([createClaudeCodeAdapter()]);
  const sessions = new SessionManager(registry, (envelope) => {
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send(IpcEvent.SessionEvent, envelope);
    }
  });
  app.on('before-quit', () => sessions.closeAll());
  registerIpcHandlers(
    {
      appInfo,
      files: new FileService(),
      git: new GitService(),
      plugins: new PluginService(app.getPath('userData'), app.getVersion()),
      registry,
      sessions,
      workspace: new WorkspaceService(app.getPath('documents')),
    },
    trustedOrigins,
  );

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
