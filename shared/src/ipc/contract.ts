import type { PermissionDecision } from '../adapter';
import type { IpcChannel } from './channels';
import type { AppInfo, CliSummary, SessionEnvelope, StartSessionRequest } from './types';

/** Request/response shape of every invoke-style channel. */
export interface IpcContract {
  [IpcChannel.AppGetInfo]: { request: void; response: AppInfo };
  [IpcChannel.CliList]: { request: void; response: CliSummary[] };
  [IpcChannel.DialogPickFolder]: { request: void; response: string | null };
  [IpcChannel.SessionStart]: { request: StartSessionRequest; response: { localId: string } };
  [IpcChannel.SessionSend]: { request: { localId: string; text: string }; response: void };
  [IpcChannel.SessionRespondPermission]: {
    request: { localId: string; requestId: string; decision: PermissionDecision };
    response: void;
  };
  [IpcChannel.SessionInterrupt]: { request: { localId: string }; response: void };
  [IpcChannel.SessionSetPermissionMode]: {
    request: { localId: string; modeId: string };
    response: void;
  };
  [IpcChannel.SessionClose]: { request: { localId: string }; response: void };
}

export type IpcRequest<C extends keyof IpcContract> = IpcContract[C]['request'];
export type IpcResponse<C extends keyof IpcContract> = IpcContract[C]['response'];

/** API exposed to the renderer through `contextBridge`. */
export interface LunaApi {
  app: {
    getInfo(): Promise<AppInfo>;
  };
  cli: {
    list(): Promise<CliSummary[]>;
  };
  dialog: {
    pickFolder(): Promise<string | null>;
  };
  session: {
    start(request: StartSessionRequest): Promise<{ localId: string }>;
    send(localId: string, text: string): Promise<void>;
    respondToPermission(
      localId: string,
      requestId: string,
      decision: PermissionDecision,
    ): Promise<void>;
    interrupt(localId: string): Promise<void>;
    setPermissionMode(localId: string, modeId: string): Promise<void>;
    close(localId: string): Promise<void>;
    /** Subscribes to session events; returns an unsubscribe function. */
    onEvent(listener: (envelope: SessionEnvelope) => void): () => void;
  };
}
