import { contextBridge, ipcRenderer } from 'electron';
import {
  IpcChannel,
  IpcEvent,
  LUNA_API_KEY,
  type LunaApi,
  type SessionEnvelope,
} from '@luna/shared';

const api: LunaApi = {
  app: {
    getInfo: () => ipcRenderer.invoke(IpcChannel.AppGetInfo),
  },
  cli: {
    list: () => ipcRenderer.invoke(IpcChannel.CliList),
  },
  dialog: {
    pickFolder: () => ipcRenderer.invoke(IpcChannel.DialogPickFolder),
  },
  session: {
    start: (request) => ipcRenderer.invoke(IpcChannel.SessionStart, request),
    send: (localId, text) => ipcRenderer.invoke(IpcChannel.SessionSend, { localId, text }),
    respondToPermission: (localId, requestId, decision) =>
      ipcRenderer.invoke(IpcChannel.SessionRespondPermission, { localId, requestId, decision }),
    interrupt: (localId) => ipcRenderer.invoke(IpcChannel.SessionInterrupt, { localId }),
    setPermissionMode: (localId, modeId) =>
      ipcRenderer.invoke(IpcChannel.SessionSetPermissionMode, { localId, modeId }),
    close: (localId) => ipcRenderer.invoke(IpcChannel.SessionClose, { localId }),
    onEvent: (listener) => {
      const wrapped = (_event: unknown, envelope: SessionEnvelope): void => listener(envelope);
      ipcRenderer.on(IpcEvent.SessionEvent, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.SessionEvent, wrapped);
      };
    },
  },
};

contextBridge.exposeInMainWorld(LUNA_API_KEY, api);
