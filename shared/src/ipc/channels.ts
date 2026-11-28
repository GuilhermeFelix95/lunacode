/** Single source of truth for every IPC channel name. */
export const IpcChannel = {
  AppGetInfo: 'app:get-info',
  CliList: 'cli:list',
  DialogPickFolder: 'dialog:pick-folder',
  FsList: 'fs:list',
  FsRead: 'fs:read',
  FsWrite: 'fs:write',
  FsStat: 'fs:stat',
  SessionStart: 'session:start',
  SessionSend: 'session:send',
  SessionRespondPermission: 'session:respond-permission',
  SessionInterrupt: 'session:interrupt',
  SessionSetPermissionMode: 'session:set-permission-mode',
  SessionClose: 'session:close',
} as const;

export type IpcChannelName = (typeof IpcChannel)[keyof typeof IpcChannel];

/** Main -> renderer push channels. */
export const IpcEvent = {
  SessionEvent: 'session:event',
} as const;

/** Name under which the preload script exposes the API on `window`. */
export const LUNA_API_KEY = 'luna';
