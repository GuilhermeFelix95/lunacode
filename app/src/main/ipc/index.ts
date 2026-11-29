import type { AdapterRegistry } from '../services/adapter-registry.service';
import type { AppInfoService } from '../services/app-info.service';
import type { BrowserAgentControl } from '../services/browser-agent-control.service';
import type { BrowserService } from '../services/browser.service';
import type { ComputerControl } from '../services/computer-control.service';
import type { ComputerSettingsStore } from '../services/computer-settings.service';
import type { ConversationLayoutService } from '../services/conversation-layout.service';
import type { FileService } from '../services/file.service';
import type { GitService } from '../services/git.service';
import type { OrchestratorService } from '../services/orchestrator.service';
import type { PreviewServer } from '../services/preview-server';
import type { PluginRuntime } from '../services/plugin-runtime.service';
import type { PluginService } from '../services/plugin.service';
import type { TerminalService } from '../services/terminal.service';
import type { UpdaterService } from '../services/updater.service';
import type { SessionManager } from '../services/session-manager.service';
import type { WorkspaceService } from '../services/workspace.service';
import type { TrustedOrigins } from '../security/trusted-origins';
import { registerAppHandlers } from './handlers/app.handler';
import { registerBrowserHandlers } from './handlers/browser.handler';
import { registerCliHandlers } from './handlers/cli.handler';
import { registerComputerHandlers } from './handlers/computer.handler';
import { registerDialogHandlers } from './handlers/dialog.handler';
import { registerFsHandlers } from './handlers/fs.handler';
import { registerGitHandlers } from './handlers/git.handler';
import { registerOrchestratorHandlers } from './handlers/orchestrator.handler';
import { registerPreviewHandlers } from './handlers/preview.handler';
import { registerPluginsHandlers } from './handlers/plugins.handler';
import { registerSessionHandlers } from './handlers/session.handler';
import { registerVisualsHandlers } from './handlers/visuals.handler';
import type { VisualsMcpServer } from '../services/visuals-mcp-server';
import type { VisualsService } from '../services/visuals.service';
import { registerTerminalHandlers } from './handlers/terminal.handler';
import { registerUpdaterHandlers } from './handlers/updater.handler';
import { registerWorkspaceHandlers } from './handlers/workspace.handler';
import { registerConversationLayoutHandlers } from './handlers/conversation-layout.handler';

export interface IpcServices {
  appInfo: AppInfoService;
  browser: BrowserService;
  browserAgent: BrowserAgentControl;
  computerControl: ComputerControl;
  computerSettings: ComputerSettingsStore;
  conversationLayout: ConversationLayoutService;
  files: FileService;
  git: GitService;
  orchestrator: OrchestratorService;
  previewServer: PreviewServer;
  plugins: PluginService;
  pluginRuntime: PluginRuntime;
  registry: AdapterRegistry;
  sessions: SessionManager;
  terminal: TerminalService;
  updater: UpdaterService;
  visuals: VisualsService;
  visualsServer: VisualsMcpServer;
  workspace: WorkspaceService;
}

/** Add one `register*Handlers` call per feature area. */
export function registerIpcHandlers(services: IpcServices, trusted: TrustedOrigins): void {
  registerAppHandlers(services, trusted);
  registerBrowserHandlers(services, trusted);
  registerCliHandlers(services, trusted);
  registerComputerHandlers(services, trusted);
  registerDialogHandlers(trusted);
  registerFsHandlers(services, trusted);
  registerGitHandlers(services, trusted);
  registerOrchestratorHandlers(services, trusted);
  registerPreviewHandlers(services, trusted);
  registerPluginsHandlers(services, trusted);
  registerSessionHandlers(services, trusted);
  registerTerminalHandlers(services, trusted);
  registerUpdaterHandlers(services, trusted);
  registerVisualsHandlers(services, trusted);
  registerWorkspaceHandlers(services, trusted);
  registerConversationLayoutHandlers(services, trusted);
}
