import { IpcChannel } from '@luna/shared';
import type { TrustedOrigins } from '../../security/trusted-origins';
import type { IpcServices } from '..';
import { handle } from '../registry';

export function registerFsHandlers({ files }: IpcServices, trusted: TrustedOrigins): void {
  handle(IpcChannel.FsList, trusted, (r) => files.list(r.root, r.path));
  handle(IpcChannel.FsRead, trusted, (r) => files.read(r.root, r.path, r.force));
  handle(IpcChannel.FsWrite, trusted, (r) => files.write(r.root, r.path, r.content));
  handle(IpcChannel.FsStat, trusted, (r) => files.stat(r.root, r.path));
}
