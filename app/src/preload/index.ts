import { contextBridge, ipcRenderer } from 'electron';
import { IpcChannel, LUNA_API_KEY, type LunaApi } from '@luna/shared';

const api: LunaApi = {
  app: {
    getInfo: () => ipcRenderer.invoke(IpcChannel.AppGetInfo),
  },
};

contextBridge.exposeInMainWorld(LUNA_API_KEY, api);
