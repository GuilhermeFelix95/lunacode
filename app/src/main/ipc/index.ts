import type { AdapterRegistry } from '../services/adapter-registry.service';
import type { AppInfoService } from '../services/app-info.service';
import type { SessionManager } from '../services/session-manager.service';
import type { TrustedOrigins } from '../security/trusted-origins';
import { registerAppHandlers } from './handlers/app.handler';
import { registerCliHandlers } from './handlers/cli.handler';
import { registerDialogHandlers } from './handlers/dialog.handler';
import { registerSessionHandlers } from './handlers/session.handler';

export interface IpcServices {
  appInfo: AppInfoService;
  registry: AdapterRegistry;
  sessions: SessionManager;
}

/** Add one `register*Handlers` call per feature area. */
export function registerIpcHandlers(services: IpcServices, trusted: TrustedOrigins): void {
  registerAppHandlers(services, trusted);
  registerCliHandlers(services, trusted);
  registerDialogHandlers(trusted);
  registerSessionHandlers(services, trusted);
}
