/** Single source of truth for every IPC channel name. */
export const IpcChannel = {
  AppGetInfo: 'app:get-info',
} as const;

export type IpcChannelName = (typeof IpcChannel)[keyof typeof IpcChannel];

/** Name under which the preload script exposes the API on `window`. */
export const LUNA_API_KEY = 'luna';
