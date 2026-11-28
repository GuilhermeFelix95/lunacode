import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { IpcContract, IpcRequest, IpcResponse } from '@luna/shared';
import type { TrustedOrigins } from '../security/trusted-origins';

export type IpcHandler<C extends keyof IpcContract> = (
  request: IpcRequest<C>,
) => IpcResponse<C> | Promise<IpcResponse<C>>;

/** Registers a typed `invoke` handler that rejects calls from untrusted frames. */
export function handle<C extends keyof IpcContract>(
  channel: C,
  trusted: TrustedOrigins,
  handler: IpcHandler<C>,
): void {
  ipcMain.handle(channel, (event: IpcMainInvokeEvent, request: IpcRequest<C>) => {
    const url = event.senderFrame?.url ?? '';
    if (!trusted.isTrusted(url)) throw new Error(`Blocked IPC call on "${channel}"`);
    return handler(request);
  });
}
