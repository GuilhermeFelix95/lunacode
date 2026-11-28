/** Single source of truth for every IPC channel name. */
export const IpcChannel = {
  AppGetInfo: 'app:get-info',
  AppSetTitleBar: 'app:set-title-bar',
  CliList: 'cli:list',
  DialogPickFolder: 'dialog:pick-folder',
  WorkspaceDefaultFolder: 'workspace:default-folder',
  ConversationLayoutLoad: 'conversation-layout:load',
  ConversationLayoutSave: 'conversation-layout:save',
  FsList: 'fs:list',
  FsRead: 'fs:read',
  FsWrite: 'fs:write',
  FsStat: 'fs:stat',
  GitStatus: 'git:status',
  GitBranches: 'git:branches',
  GitSwitch: 'git:switch',
  GitCreateBranch: 'git:create-branch',
  GitWorktrees: 'git:worktrees',
  GitWorktreeAdd: 'git:worktree-add',
  GitWorktreeRemove: 'git:worktree-remove',
  GitInit: 'git:init',
  GitDiff: 'git:diff',
  PluginsList: 'plugins:list',
  PluginsDrafts: 'plugins:drafts',
  PluginsPrepare: 'plugins:prepare',
  PluginsConfirm: 'plugins:confirm',
  PluginsCancel: 'plugins:cancel',
  PluginsSetEnabled: 'plugins:set-enabled',
  PluginsUpdate: 'plugins:update',
  PluginsCheckUpdates: 'plugins:check-updates',
  PluginsUninstall: 'plugins:uninstall',
  PluginsStatusItems: 'plugins:status-items',
  PluginsStatusClick: 'plugins:status-click',
  PluginsContributions: 'plugins:contributions',
  PluginsRunCommand: 'plugins:run-command',
  PluginsSetProject: 'plugins:set-project',
  PluginsPanelMessage: 'plugins:panel-message',
  SessionStart: 'session:start',
  SessionSend: 'session:send',
  SessionRespondPermission: 'session:respond-permission',
  SessionInterrupt: 'session:interrupt',
  SessionSetPermissionMode: 'session:set-permission-mode',
  SessionSetEffort: 'session:set-effort',
  SessionListCommands: 'session:list-commands',
  SessionListCommandsFor: 'session:list-commands-for',
  SessionUsageFor: 'session:usage-for',
  SessionListModels: 'session:list-models',
  SessionListModelsFor: 'session:list-models-for',
  SessionSetModel: 'session:set-model',
  SessionClose: 'session:close',
} as const;

export type IpcChannelName = (typeof IpcChannel)[keyof typeof IpcChannel];

/** Main -> renderer push channels. */
export const IpcEvent = {
  SessionEvent: 'session:event',
  PluginsChanged: 'plugins:changed',
  PluginsPanelPost: 'plugins:panel-post',
} as const;

/** Name under which the preload script exposes the API on `window`. */
export const LUNA_API_KEY = 'luna';
