import type { AppInfoService } from '../services/app-info.service';
import type { TrustedOrigins } from '../security/trusted-origins';
import { registerAppHandlers } from './handlers/app.handler';

export interface IpcServices {
  appInfo: AppInfoService;
}

/** Add one `register*Handlers` call per feature area. */
export function registerIpcHandlers(services: IpcServices, trusted: TrustedOrigins): void {
  registerAppHandlers(services, trusted);
}
