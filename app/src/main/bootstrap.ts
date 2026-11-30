import { app, BrowserWindow, Menu, shell, utilityProcess } from 'electron';
import { autoUpdater } from 'electron-updater';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createAntigravityAdapter } from '@luna/adapter-antigravity';
import { createClaudeCodeAdapter } from '@luna/adapter-claude-code';
import { createCodexAdapter } from '@luna/adapter-codex';
import { createOpenCodeAdapter } from '@luna/adapter-opencode';
import {
  IpcEvent,
  type BrowserState,
  type TerminalDataEvent,
  type TerminalExitEvent,
} from '@luna/shared';
import { registerIpcHandlers } from './ipc';
import { AdapterRegistry } from './services/adapter-registry.service';
import { AppInfoService } from './services/app-info.service';
import { BrowserAgentControl } from './services/browser-agent-control.service';
import { BrowserMcpServer } from './services/browser-mcp-server';
import { BrowserService } from './services/browser.service';
import { ComputerControl } from './services/computer-control.service';
import { ComputerMcpServer } from './services/computer-mcp-server';
import { VisualsMcpServer } from './services/visuals-mcp-server';
import { VisualsService } from './services/visuals.service';
import { ComputerRuntime } from './services/computer-runtime.service';
import { spawnPowerShellRuntime } from './services/computer-runtime-process';
import { ComputerSettingsStore } from './services/computer-settings.service';
import { ConversationLayoutService } from './services/conversation-layout.service';
import { GitService } from './services/git.service';
import { OrchestratorMcpServer } from './services/orchestrator-mcp-server';
import { OrchestratorService } from './services/orchestrator.service';
import { PreviewServer } from './services/preview-server';
import { FileService } from './services/file.service';
import { PluginRuntime } from './services/plugin-runtime.service';
import computerRuntimeSource from './native/computer-runtime.ps1?raw';
import pluginDocs from '../../../docs/plugins.md?raw';
import { PluginService } from './services/plugin.service';
import { SessionManager } from './services/session-manager.service';
import { TerminalService } from './services/terminal.service';
import { UpdaterService, type NativeUpdaterDriver } from './services/updater.service';
import { hasChildProcess, shellsOnPath, spawnPty } from './services/terminal-system';
import { WorkspaceService } from './services/workspace.service';
import { applyCsp } from './security/csp';
import { handlePluginScheme, registerPluginScheme } from './security/plugin-protocol';
import { createTrustedOrigins } from './security/trusted-origins';
import { createBrowserView } from './window/browser-view';
import { createComputerOverlay } from './window/computer-overlay';
import { createMainWindow, WINDOWS_APP_ID } from './window/create-main-window';
import { guardClose } from './window/guard-close';

/** Composition root: builds services, wires IPC and opens the first window. */
export async function bootstrap(): Promise<void> {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }

  const isDev = !app.isPackaged;
  if (process.platform === 'win32') {
    app.setAppUserModelId(isDev ? 'dev.lunacode.app.dev' : WINDOWS_APP_ID);
  }
  registerPluginScheme();
  await app.whenReady();
  // Expose the renderer DOM to OS accessibility APIs (screen readers & desktop automation).
  app.setAccessibilitySupportEnabled(true);
  const trustedOrigins = createTrustedOrigins({
    devServerUrl: process.env['ELECTRON_RENDERER_URL'],
  });

  Menu.setApplicationMenu(null);
  applyCsp({ isDev });

  const appInfo = new AppInfoService({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    isDev,
  });
  const registry = new AdapterRegistry([
    createClaudeCodeAdapter(),
    createCodexAdapter(),
    createAntigravityAdapter(),
    createOpenCodeAdapter(),
  ]);
  registry.prewarm();
  const browser = new BrowserService({
    createView: (partition) => {
      const [win] = BrowserWindow.getAllWindows();
      if (!win) throw new Error('No window to draw the browser in');
      return createBrowserView(win, partition);
    },
    onState: (state: BrowserState) => {
      for (const win of BrowserWindow.getAllWindows())
        win.webContents.send(IpcEvent.BrowserState, state);
    },
  });
  app.on('will-quit', () => browser.hideAll());
  const browserMcp = new BrowserMcpServer(
    (cwd) => browser.pageForAgent(cwd),
    (cwd) => browser.tabsFor(cwd),
  );
  void browserMcp.start().catch(() => undefined);
  app.on('will-quit', () => browserMcp.stop());
  const browserAgent = new BrowserAgentControl(
    join(app.getPath('userData'), 'browser-agent.json'),
    browserMcp,
    browser,
  );
  await browserAgent.load();
  const computerSettings = new ComputerSettingsStore(
    join(app.getPath('userData'), 'computer-use.json'),
  );
  await computerSettings.load();
  const computerScript = join(app.getPath('userData'), 'computer-runtime.ps1');
  const computerRuntime = new ComputerRuntime(() => spawnPowerShellRuntime(computerScript));
  const overlay = createComputerOverlay(() => computerControl.stop());
  const computerControl = new ComputerControl(
    computerRuntime,
    () => computerSettings.get(),
    (active) => (active ? overlay.show() : overlay.hide()),
    (event) => overlay.pointer(event),
  );
  const computerMcp = new ComputerMcpServer(computerControl);
  if (process.platform === 'win32') {
    await writeFile(computerScript, computerRuntimeSource, 'utf8');
    void computerMcp.start().catch(() => undefined);
  }
  const visuals = new VisualsService(join(app.getPath('userData'), 'visuals'), (change) => {
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send(IpcEvent.VisualsChanged, change);
    }
  });
  const visualsServer = new VisualsMcpServer(visuals);
  void visualsServer.start().catch(() => undefined);
  app.on('will-quit', () => {
    visualsServer.stop();
    computerMcp.stop();
    computerRuntime.stop();
    overlay.hide();
  });
  const git = new GitService();
  const orchestratorMcpRef: { current?: OrchestratorMcpServer } = {};
  const sessions = new SessionManager(
    registry,
    (envelope) => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send(IpcEvent.SessionEvent, envelope);
      }
    },
    (cwd, localId) => [
      ...browserMcp.configFor(cwd),
      ...computerMcp.configFor(),
      ...visualsServer.configFor(localId),
      ...(orchestratorMcpRef.current?.configFor(localId) ?? []),
    ],
  );
  const orchestrator = new OrchestratorService(
    sessions,
    git,
    (task) => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send(IpcEvent.OrchestratorTaskChanged, task);
      }
    },
    (event) => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send(IpcEvent.OrchestratorConfigChanged, event);
      }
    },
    registry,
  );
  const orchestratorMcp = new OrchestratorMcpServer(orchestrator);
  orchestratorMcpRef.current = orchestratorMcp;
  void orchestratorMcp.start().catch(() => undefined);
  const previewServer = new PreviewServer();
  void previewServer.start().catch(() => undefined);
  app.on('will-quit', () => {
    orchestratorMcp.stop();
    previewServer.stop();
  });
  app.on('before-quit', () => sessions.closeAll());
  const broadcast = (channel: string, payload: TerminalDataEvent | TerminalExitEvent): void => {
    for (const win of BrowserWindow.getAllWindows()) win.webContents.send(channel, payload);
  };
  const terminal = new TerminalService({
    spawn: spawnPty,
    shells: shellsOnPath,
    hasChildren: hasChildProcess,
    env: process.env,
    onData: (event) => broadcast(IpcEvent.TerminalData, event),
    onExit: (event) => broadcast(IpcEvent.TerminalExit, event),
  });
  app.on('will-quit', () => terminal.killAll());
  const plugins = new PluginService(app.getPath('userData'), app.getVersion());
  void plugins.installDocs(pluginDocs);
  handlePluginScheme(plugins);
  const pluginRuntime = new PluginRuntime(
    plugins,
    (launch) => {
      const child = utilityProcess.fork(launch.entry, [], {
        cwd: launch.cwd,
        serviceName: `luna-plugin-${launch.id}`,
        stdio: 'ignore',
      });
      return {
        postMessage: (message) => child.postMessage(message),
        onMessage: (listener) => child.on('message', listener),
        onExit: (listener) => child.on('exit', () => listener()),
        kill: () => {
          child.kill();
        },
      };
    },
    app.getVersion(),
    () => {
      for (const win of BrowserWindow.getAllWindows())
        win.webContents.send(IpcEvent.PluginsChanged);
    },
    (post) => {
      for (const win of BrowserWindow.getAllWindows())
        win.webContents.send(IpcEvent.PluginsPanelPost, post);
    },
  );
  app.on('before-quit', () => pluginRuntime.stopAll());
  let updaterDriver: NativeUpdaterDriver | undefined;
  if (!isDev) {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    updaterDriver = {
      onChecking: (fn) => void autoUpdater.on('checking-for-update', fn),
      onAvailable: (fn) => void autoUpdater.on('update-available', fn),
      onNotAvailable: (fn) => void autoUpdater.on('update-not-available', fn),
      onProgress: (fn) => void autoUpdater.on('download-progress', (p) => fn(p.percent)),
      onDownloaded: (fn) => void autoUpdater.on('update-downloaded', fn),
      onError: (fn) => void autoUpdater.on('error', (err) => fn(err.message)),
      checkForUpdates: async () => {
        await autoUpdater.checkForUpdates();
      },
      downloadUpdate: async () => {
        await autoUpdater.downloadUpdate();
      },
      quitAndInstall: () => autoUpdater.quitAndInstall(),
    };
  }
  const updater = new UpdaterService({
    currentVersion: app.getVersion(),
    canAutoInstall: !isDev,
    ...(updaterDriver && { driver: updaterDriver }),
    openExternal: (url) => shell.openExternal(url),
    onChange: (state) => {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send(IpcEvent.UpdaterChanged, state);
      }
    },
  });
  registerIpcHandlers(
    {
      appInfo,
      browser,
      browserAgent,
      computerControl,
      computerSettings,
      visuals,
      visualsServer,
      conversationLayout: new ConversationLayoutService(
        join(app.getPath('userData'), 'conversation-layout.json'),
      ),
      files: new FileService(),
      git,
      orchestrator,
      previewServer,
      plugins,
      pluginRuntime,
      registry,
      sessions,
      terminal,
      updater,
      workspace: new WorkspaceService(app.getPath('documents')),
    },
    trustedOrigins,
  );

  const open = (): BrowserWindow => {
    const win = createMainWindow({ trustedOrigins, isDev });
    // Clear any native browser views when the renderer reloads (e.g. HMR) or closes so no blank box lingers.
    win.webContents.on('did-start-navigation', (_event, _url, isInPlace, isMainFrame) => {
      if (isMainFrame && !isInPlace) browser.hideAll();
    });
    win.webContents.on('render-process-gone', () => browser.hideAll());
    win.on('closed', () => browser.hideAll());
    guardClose(win, () => terminal.hasRunningProcess());
    return win;
  };
  open();
  void pluginRuntime.startAll();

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
