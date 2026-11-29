import { IpcChannel } from '@luna/shared';
import { handle } from '../registry';
import type { TrustedOrigins } from '../../security/trusted-origins';
import type { IpcServices } from '../index';

export function registerPreviewHandlers(
  { previewServer }: IpcServices,
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.PreviewUrl, trusted, ({ root, path }) => previewServer.urlFor(root, path));
}
