import { IpcChannel } from '@luna/shared';
import type { TrustedOrigins } from '../../security/trusted-origins';
import type { IpcServices } from '..';
import { handle } from '../registry';

export function registerTerminalHandlers({ terminal }: IpcServices, trusted: TrustedOrigins): void {
  handle(IpcChannel.TerminalShells, trusted, () => terminal.listShells());
  handle(IpcChannel.TerminalCreate, trusted, (r) => terminal.create(r));
  handle(IpcChannel.TerminalWrite, trusted, (r) => terminal.write(r.id, r.data));
  handle(IpcChannel.TerminalResize, trusted, (r) => terminal.resize(r.id, r.cols, r.rows));
  handle(IpcChannel.TerminalKill, trusted, (r) => terminal.kill(r.id));
  handle(IpcChannel.TerminalBusy, trusted, (r) => terminal.hasRunningProcess(r.id));
}
