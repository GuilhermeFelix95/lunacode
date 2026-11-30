import { contextBridge, ipcRenderer } from 'electron';
import {
  IpcChannel,
  IpcEvent,
  LUNA_API_KEY,
  type LunaApi,
  type SessionEnvelope,
} from '@luna/shared';

const api: LunaApi = {
  terminal: {
    shells: () => ipcRenderer.invoke(IpcChannel.TerminalShells),
    create: (request) => ipcRenderer.invoke(IpcChannel.TerminalCreate, request),
    write: (id, data) => ipcRenderer.invoke(IpcChannel.TerminalWrite, { id, data }),
    resize: (id, cols, rows) => ipcRenderer.invoke(IpcChannel.TerminalResize, { id, cols, rows }),
    kill: (id) => ipcRenderer.invoke(IpcChannel.TerminalKill, { id }),
    busy: (id) => ipcRenderer.invoke(IpcChannel.TerminalBusy, { id }),
    onData: (listener) => {
      const wrapped = (_event: unknown, e: Parameters<typeof listener>[0]): void => listener(e);
      ipcRenderer.on(IpcEvent.TerminalData, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.TerminalData, wrapped);
      };
    },
    onExit: (listener) => {
      const wrapped = (_event: unknown, e: Parameters<typeof listener>[0]): void => listener(e);
      ipcRenderer.on(IpcEvent.TerminalExit, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.TerminalExit, wrapped);
      };
    },
  },
  browser: {
    show: (cwd, bounds) => ipcRenderer.invoke(IpcChannel.BrowserShow, { cwd, bounds }),
    setBounds: (cwd, bounds) => ipcRenderer.invoke(IpcChannel.BrowserBounds, { cwd, bounds }),
    navigate: (cwd, url) => ipcRenderer.invoke(IpcChannel.BrowserNavigate, { cwd, url }),
    nav: (cwd, action) => ipcRenderer.invoke(IpcChannel.BrowserNav, { cwd, action }),
    hide: (cwd) => ipcRenderer.invoke(IpcChannel.BrowserHide, { cwd }),
    tab: (cwd, action, options) =>
      ipcRenderer.invoke(IpcChannel.BrowserTab, { cwd, action, ...options }),
    getAgentControl: () => ipcRenderer.invoke(IpcChannel.BrowserAgentGet),
    setAgentControl: (enabled) => ipcRenderer.invoke(IpcChannel.BrowserAgentSet, { enabled }),
    onState: (listener) => {
      const wrapped = (_event: unknown, e: Parameters<typeof listener>[0]): void => listener(e);
      ipcRenderer.on(IpcEvent.BrowserState, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.BrowserState, wrapped);
      };
    },
  },
  computer: {
    get: () => ipcRenderer.invoke(IpcChannel.ComputerGet),
    set: (patch) => ipcRenderer.invoke(IpcChannel.ComputerSet, patch),
  },
  visuals: {
    list: (sessionId) => ipcRenderer.invoke(IpcChannel.VisualsList, { sessionId }),
    get: (sessionId, id) => ipcRenderer.invoke(IpcChannel.VisualsGet, { sessionId, id }),
    remove: (sessionId, id) => ipcRenderer.invoke(IpcChannel.VisualsRemove, { sessionId, id }),
    viewUrl: (sessionId, id) => ipcRenderer.invoke(IpcChannel.VisualsViewUrl, { sessionId, id }),
    onChanged: (listener) => {
      const wrapped = (_event: unknown, e: Parameters<typeof listener>[0]): void => listener(e);
      ipcRenderer.on(IpcEvent.VisualsChanged, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.VisualsChanged, wrapped);
      };
    },
  },
  app: {
    getInfo: () => ipcRenderer.invoke(IpcChannel.AppGetInfo),
    setTitleBar: (colors) => ipcRenderer.invoke(IpcChannel.AppSetTitleBar, colors),
    notify: (title, body) => ipcRenderer.invoke(IpcChannel.AppNotify, { title, body }),
  },
  cli: {
    list: () => ipcRenderer.invoke(IpcChannel.CliList),
  },
  dialog: {
    pickFolder: () => ipcRenderer.invoke(IpcChannel.DialogPickFolder),
  },
  workspace: {
    defaultFolder: () => ipcRenderer.invoke(IpcChannel.WorkspaceDefaultFolder),
  },
  conversationLayout: {
    load: () => ipcRenderer.invoke(IpcChannel.ConversationLayoutLoad),
    save: (layout) => ipcRenderer.invoke(IpcChannel.ConversationLayoutSave, layout),
  },
  fs: {
    list: (root, dir) => ipcRenderer.invoke(IpcChannel.FsList, { root, path: dir }),
    read: (root, path, force) => ipcRenderer.invoke(IpcChannel.FsRead, { root, path, force }),
    write: (root, path, content) => ipcRenderer.invoke(IpcChannel.FsWrite, { root, path, content }),
    stat: (root, path) => ipcRenderer.invoke(IpcChannel.FsStat, { root, path }),
  },
  git: {
    status: (root) => ipcRenderer.invoke(IpcChannel.GitStatus, { root }),
    branches: (root) => ipcRenderer.invoke(IpcChannel.GitBranches, { root }),
    switchBranch: (root, name) => ipcRenderer.invoke(IpcChannel.GitSwitch, { root, name }),
    createBranch: (root, name) => ipcRenderer.invoke(IpcChannel.GitCreateBranch, { root, name }),
    worktrees: (root) => ipcRenderer.invoke(IpcChannel.GitWorktrees, { root }),
    addWorktree: (root, path, branch) =>
      ipcRenderer.invoke(IpcChannel.GitWorktreeAdd, { root, path, branch }),
    removeWorktree: (root, path, force) =>
      ipcRenderer.invoke(IpcChannel.GitWorktreeRemove, { root, path, force }),
    init: (root) => ipcRenderer.invoke(IpcChannel.GitInit, { root }),
    diff: (root, path, force) => ipcRenderer.invoke(IpcChannel.GitDiff, { root, path, force }),
  },
  plugins: {
    list: () => ipcRenderer.invoke(IpcChannel.PluginsList),
    drafts: () => ipcRenderer.invoke(IpcChannel.PluginsDrafts),
    prepare: (source, ref, opId) =>
      ipcRenderer.invoke(IpcChannel.PluginsPrepare, { source, ref, opId }),
    confirm: (stagingId) => ipcRenderer.invoke(IpcChannel.PluginsConfirm, { stagingId }),
    cancel: (target) => ipcRenderer.invoke(IpcChannel.PluginsCancel, target),
    setEnabled: (id, enabled) => ipcRenderer.invoke(IpcChannel.PluginsSetEnabled, { id, enabled }),
    update: (id) => ipcRenderer.invoke(IpcChannel.PluginsUpdate, { id }),
    checkUpdates: () => ipcRenderer.invoke(IpcChannel.PluginsCheckUpdates),
    uninstall: (id, deleteData) =>
      ipcRenderer.invoke(IpcChannel.PluginsUninstall, { id, deleteData }),
    statusItems: () => ipcRenderer.invoke(IpcChannel.PluginsStatusItems),
    statusClick: (pluginId, itemId) =>
      ipcRenderer.invoke(IpcChannel.PluginsStatusClick, { pluginId, itemId }),
    contributions: () => ipcRenderer.invoke(IpcChannel.PluginsContributions),
    runCommand: (pluginId, commandId) =>
      ipcRenderer.invoke(IpcChannel.PluginsRunCommand, { pluginId, commandId }),
    setProject: (folder, branch) =>
      ipcRenderer.invoke(IpcChannel.PluginsSetProject, { folder, branch }),
    panelMessage: (pluginId, panelId, data) =>
      ipcRenderer.invoke(IpcChannel.PluginsPanelMessage, { pluginId, panelId, data }),
    onPanelPost: (listener) => {
      const wrapped = (_event: unknown, post: Parameters<typeof listener>[0]): void =>
        listener(post);
      ipcRenderer.on(IpcEvent.PluginsPanelPost, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.PluginsPanelPost, wrapped);
      };
    },
    onChanged: (listener) => {
      const wrapped = (): void => listener();
      ipcRenderer.on(IpcEvent.PluginsChanged, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.PluginsChanged, wrapped);
      };
    },
  },
  session: {
    start: (request) => ipcRenderer.invoke(IpcChannel.SessionStart, request),
    warm: (request) => ipcRenderer.invoke(IpcChannel.SessionWarm, request),
    send: (localId, text, images) =>
      ipcRenderer.invoke(IpcChannel.SessionSend, { localId, text, images }),
    respondToPermission: (localId, requestId, decision) =>
      ipcRenderer.invoke(IpcChannel.SessionRespondPermission, { localId, requestId, decision }),
    interrupt: (localId) => ipcRenderer.invoke(IpcChannel.SessionInterrupt, { localId }),
    setPermissionMode: (localId, modeId) =>
      ipcRenderer.invoke(IpcChannel.SessionSetPermissionMode, { localId, modeId }),
    setEffort: (localId, effortId) =>
      ipcRenderer.invoke(IpcChannel.SessionSetEffort, { localId, effortId }),
    listCommands: (localId) => ipcRenderer.invoke(IpcChannel.SessionListCommands, { localId }),
    listCommandsFor: (cliId, cwd) =>
      ipcRenderer.invoke(IpcChannel.SessionListCommandsFor, { cliId, cwd }),
    usageFor: (cliId, cwd) => ipcRenderer.invoke(IpcChannel.SessionUsageFor, { cliId, cwd }),
    listModels: (localId) => ipcRenderer.invoke(IpcChannel.SessionListModels, { localId }),
    listModelsFor: (cliId, cwd) =>
      ipcRenderer.invoke(IpcChannel.SessionListModelsFor, { cliId, cwd }),
    setModel: (localId, modelId) =>
      ipcRenderer.invoke(IpcChannel.SessionSetModel, { localId, modelId }),
    saveHandoffTranscript: (content) =>
      ipcRenderer.invoke(IpcChannel.SessionSaveHandoffTranscript, { content }),
    close: (localId) => ipcRenderer.invoke(IpcChannel.SessionClose, { localId }),
    onEvent: (listener) => {
      const wrapped = (_event: unknown, envelope: SessionEnvelope): void => listener(envelope);
      ipcRenderer.on(IpcEvent.SessionEvent, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.SessionEvent, wrapped);
      };
    },
  },
  orchestrator: {
    getConfig: (sessionId) => ipcRenderer.invoke(IpcChannel.OrchestratorGetConfig, { sessionId }),
    setConfig: (sessionId, config) =>
      ipcRenderer.invoke(IpcChannel.OrchestratorSetConfig, { sessionId, config }),
    listTasks: (sessionId) => ipcRenderer.invoke(IpcChannel.OrchestratorListTasks, { sessionId }),
    onTaskChanged: (listener) => {
      const wrapped = (_event: unknown, task: Parameters<typeof listener>[0]): void =>
        listener(task);
      ipcRenderer.on(IpcEvent.OrchestratorTaskChanged, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.OrchestratorTaskChanged, wrapped);
      };
    },
    onConfigChanged: (listener) => {
      const wrapped = (_event: unknown, event: Parameters<typeof listener>[0]): void =>
        listener(event);
      ipcRenderer.on(IpcEvent.OrchestratorConfigChanged, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.OrchestratorConfigChanged, wrapped);
      };
    },
  },
  preview: {
    url: (root, path) => ipcRenderer.invoke(IpcChannel.PreviewUrl, { root, path }),
  },
  updater: {
    getState: () => ipcRenderer.invoke(IpcChannel.UpdaterGetState),
    check: () => ipcRenderer.invoke(IpcChannel.UpdaterCheck),
    download: () => ipcRenderer.invoke(IpcChannel.UpdaterDownload),
    install: () => ipcRenderer.invoke(IpcChannel.UpdaterInstall),
    openRelease: () => ipcRenderer.invoke(IpcChannel.UpdaterOpenRelease),
    onChanged: (listener) => {
      const wrapped = (_event: unknown, state: Parameters<typeof listener>[0]): void =>
        listener(state);
      ipcRenderer.on(IpcEvent.UpdaterChanged, wrapped);
      return () => {
        ipcRenderer.removeListener(IpcEvent.UpdaterChanged, wrapped);
      };
    },
  },
};

contextBridge.exposeInMainWorld(LUNA_API_KEY, api);
