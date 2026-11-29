import { IpcChannel } from '@luna/shared';
import type { TrustedOrigins } from '../../security/trusted-origins';
import type { IpcServices } from '..';
import { handle } from '../registry';

export function registerComputerHandlers(
  { computerSettings }: IpcServices,
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.ComputerGet, trusted, () => computerSettings.get());
  handle(IpcChannel.ComputerSet, trusted, (patch) => computerSettings.set(patch));
}
