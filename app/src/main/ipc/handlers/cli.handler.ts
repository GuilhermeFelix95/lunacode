import { IpcChannel } from '@luna/shared';
import type { AdapterRegistry } from '../../services/adapter-registry.service';
import type { TrustedOrigins } from '../../security/trusted-origins';
import { handle } from '../registry';

export function registerCliHandlers(
  services: { registry: AdapterRegistry },
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.CliList, trusted, () => services.registry.list());
}
