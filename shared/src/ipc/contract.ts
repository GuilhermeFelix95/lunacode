import type { IpcChannel } from './channels';
import type { AppInfo } from './types';

/** Request/response shape of every invoke-style channel. */
export interface IpcContract {
  [IpcChannel.AppGetInfo]: { request: void; response: AppInfo };
}

export type IpcRequest<C extends keyof IpcContract> = IpcContract[C]['request'];
export type IpcResponse<C extends keyof IpcContract> = IpcContract[C]['response'];

/** API exposed to the renderer through `contextBridge`. */
export interface LunaApi {
  app: {
    getInfo(): Promise<AppInfo>;
  };
}
