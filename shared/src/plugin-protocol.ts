/**
 * Message protocol between Luna and a plugin's Node process: JSON-RPC 2.0 objects sent with
 * `postMessage` (the plugin uses `process.parentPort`). A message without `id` is a notification.
 */

/** Host -> plugin notification, sent once right after the process starts. */
export const PluginNotification = {
  Init: 'luna.init',
  StatusBarClick: 'statusBar.click',
  CommandRun: 'command.run',
  Project: 'luna.project',
  PanelMessage: 'panel.message',
} as const;

/** Plugin -> host methods. */
export const PluginMethod = {
  StatusBarSet: 'statusBar.set',
  StatusBarRemove: 'statusBar.remove',
  PanelPost: 'panel.post',
} as const;

/** The folder and branch of the session the user is looking at; null when there is none. */
export interface PluginProject {
  folder: string | null;
  branch: string | null;
}

export interface PluginInitParams {
  apiVersion: number;
  lunaVersion: string;
  /** Folder the plugin may use for its own saved data. */
  dataDir: string;
  project: PluginProject;
}

export interface StatusBarSetParams {
  id: string;
  text: string;
  tooltip?: string;
  /** When true, a click is sent back as `statusBar.click`. */
  clickable?: boolean;
  /** One of `STATUS_ICONS`; shown before the text. */
  icon?: string;
}

/** Icons a status bar item may use (lucide names). Fixed so plugins cannot load their own. */
export const STATUS_ICONS = [
  'activity',
  'bell',
  'check',
  'clock',
  'cloud',
  'code',
  'cpu',
  'flame',
  'git-branch',
  'heart',
  'info',
  'list',
  'play',
  'rocket',
  'star',
  'terminal',
  'triangle-alert',
  'zap',
] as const;

/** `Ctrl+Alt+R`, `Ctrl+Alt+Shift+7`, `Ctrl+Alt+F5`. Ctrl+Alt is required so Luna's own keys stay free. */
export const COMMAND_KEYBINDING = /^Ctrl\+Alt(?:\+Shift)?\+(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/;

export const RpcError = {
  InvalidRequest: -32600,
  MethodNotFound: -32601,
  InvalidParams: -32602,
} as const;

export type RpcId = string | number;

export interface RpcRequest {
  jsonrpc: '2.0';
  id?: RpcId;
  method: string;
  params?: unknown;
}

export type RpcResponse =
  | { jsonrpc: '2.0'; id: RpcId; result: null }
  | { jsonrpc: '2.0'; id: RpcId | null; error: { code: number; message: string } };

/** URL scheme that serves a plugin's own theme files (CSS, images, fonts) to the renderer. */
export const PLUGIN_ASSET_SCHEME = 'luna-plugin';

/** Largest message, as JSON text, between a plugin and its panel. */
export const PANEL_MESSAGE_MAX = 64 * 1024;
export const PROJECT_FOLDER_MAX = 1024;
export const PROJECT_BRANCH_MAX = 256;
export const STATUS_ITEM_ID_MAX = 64;
export const STATUS_TEXT_MAX = 80;
export const STATUS_TOOLTIP_MAX = 200;
export const STATUS_ITEMS_PER_PLUGIN_MAX = 8;
