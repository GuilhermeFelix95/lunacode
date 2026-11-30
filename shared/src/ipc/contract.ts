import type {
  CommandInfo,
  ImageAttachment,
  ModelInfo,
  PermissionDecision,
  UsageInfo,
} from '../adapter';
import type {
  OrchestratorConfigChangedEvent,
  OrchestratorSessionConfig,
  OrchestratorTaskRecord,
} from '../orchestrator';
import type { UpdateState } from '../updater';
import type { IpcChannel } from './channels';
import type {
  AppInfo,
  BrowserBounds,
  BrowserNavAction,
  BrowserState,
  BrowserTabAction,
  CliSummary,
  ComputerSettings,
  Visual,
  VisualsChange,
  ConversationLayout,
  FileEntry,
  FilePathRequest,
  FileReadResult,
  FileStatResult,
  GitActionResult,
  GitBranch,
  GitDiffResult,
  GitStatusResult,
  GitWorktree,
  PluginActionResult,
  PluginDraftsResult,
  PluginListResult,
  PluginContributions,
  PluginPanelPost,
  PluginPrepareResult,
  PluginUpdatesResult,
  PluginStatusItem,
  SessionEnvelope,
  StartSessionRequest,
  TerminalCreateRequest,
  TerminalCreateResult,
  TerminalDataEvent,
  TerminalExitEvent,
  TerminalShell,
} from './types';

/** Request/response shape of every invoke-style channel. */
export interface IpcContract {
  [IpcChannel.AppGetInfo]: { request: void; response: AppInfo };
  [IpcChannel.CliList]: { request: void; response: CliSummary[] };
  [IpcChannel.DialogPickFolder]: { request: void; response: string | null };
  [IpcChannel.WorkspaceDefaultFolder]: { request: void; response: string };
  [IpcChannel.ConversationLayoutLoad]: { request: void; response: ConversationLayout };
  [IpcChannel.ConversationLayoutSave]: { request: ConversationLayout; response: void };
  [IpcChannel.FsList]: { request: FilePathRequest; response: FileEntry[] };
  [IpcChannel.FsRead]: { request: FilePathRequest & { force?: boolean }; response: FileReadResult };
  [IpcChannel.FsWrite]: {
    request: FilePathRequest & { content: string };
    response: { mtimeMs: number };
  };
  [IpcChannel.FsStat]: { request: FilePathRequest; response: FileStatResult };
  [IpcChannel.GitStatus]: { request: { root: string }; response: GitStatusResult };
  [IpcChannel.GitBranches]: { request: { root: string }; response: GitBranch[] };
  [IpcChannel.GitSwitch]: { request: { root: string; name: string }; response: GitActionResult };
  [IpcChannel.GitCreateBranch]: {
    request: { root: string; name: string };
    response: GitActionResult;
  };
  [IpcChannel.GitWorktrees]: { request: { root: string }; response: GitWorktree[] };
  [IpcChannel.GitWorktreeAdd]: {
    request: { root: string; path: string; branch: string };
    response: GitActionResult;
  };
  [IpcChannel.GitWorktreeRemove]: {
    request: { root: string; path: string; force: boolean };
    response: GitActionResult;
  };
  [IpcChannel.GitInit]: { request: { root: string }; response: GitActionResult };
  [IpcChannel.GitDiff]: {
    request: { root: string; path: string; force?: boolean };
    response: GitDiffResult;
  };
  [IpcChannel.PluginsList]: { request: void; response: PluginListResult };
  [IpcChannel.PluginsDrafts]: { request: void; response: PluginDraftsResult };
  [IpcChannel.PluginsPrepare]: {
    request: { source: string; ref: string | null; opId: string };
    response: PluginPrepareResult;
  };
  [IpcChannel.PluginsConfirm]: { request: { stagingId: string }; response: PluginActionResult };
  /** Stops a running clone (by `opId`) or discards a kept staging copy (by `stagingId`). */
  [IpcChannel.PluginsCancel]: {
    request: { opId?: string; stagingId?: string };
    response: void;
  };
  [IpcChannel.PluginsSetEnabled]: {
    request: { id: string; enabled: boolean };
    response: PluginActionResult;
  };
  [IpcChannel.PluginsUpdate]: { request: { id: string }; response: PluginActionResult };
  [IpcChannel.PluginsCheckUpdates]: { request: void; response: PluginUpdatesResult };
  [IpcChannel.PluginsUninstall]: {
    request: { id: string; deleteData: boolean };
    response: PluginActionResult;
  };
  [IpcChannel.PluginsStatusItems]: { request: void; response: PluginStatusItem[] };
  [IpcChannel.PluginsStatusClick]: {
    request: { pluginId: string; itemId: string };
    response: void;
  };
  [IpcChannel.PluginsContributions]: { request: void; response: PluginContributions };
  [IpcChannel.PluginsRunCommand]: {
    request: { pluginId: string; commandId: string };
    response: void;
  };
  [IpcChannel.PluginsSetProject]: {
    request: { folder: string | null; branch: string | null };
    response: void;
  };
  [IpcChannel.PluginsPanelMessage]: {
    request: { pluginId: string; panelId: string; data: unknown };
    response: void;
  };
  [IpcChannel.SessionStart]: { request: StartSessionRequest; response: { localId: string } };
  [IpcChannel.SessionWarm]: { request: StartSessionRequest; response: void };
  [IpcChannel.SessionSend]: {
    request: { localId: string; text: string; images?: ImageAttachment[] };
    response: void;
  };
  [IpcChannel.SessionRespondPermission]: {
    request: { localId: string; requestId: string; decision: PermissionDecision };
    response: void;
  };
  [IpcChannel.SessionInterrupt]: { request: { localId: string }; response: void };
  [IpcChannel.SessionSetPermissionMode]: {
    request: { localId: string; modeId: string };
    response: void;
  };
  [IpcChannel.SessionSetEffort]: {
    request: { localId: string; effortId: string };
    response: void;
  };
  [IpcChannel.SessionListCommands]: { request: { localId: string }; response: CommandInfo[] };
  [IpcChannel.SessionListCommandsFor]: {
    request: { cliId: string; cwd: string };
    response: CommandInfo[];
  };
  [IpcChannel.SessionUsageFor]: {
    request: { cliId: string; cwd: string };
    response: UsageInfo | null;
  };
  [IpcChannel.SessionListModels]: { request: { localId: string }; response: ModelInfo[] };
  [IpcChannel.SessionListModelsFor]: {
    request: { cliId: string; cwd: string };
    response: ModelInfo[];
  };
  [IpcChannel.SessionSetModel]: {
    request: { localId: string; modelId: string };
    response: void;
  };
  [IpcChannel.SessionSaveHandoffTranscript]: {
    request: { content: string };
    response: { path: string };
  };
  [IpcChannel.SessionClose]: { request: { localId: string }; response: void };
  [IpcChannel.TerminalShells]: { request: void; response: TerminalShell[] };
  [IpcChannel.TerminalCreate]: { request: TerminalCreateRequest; response: TerminalCreateResult };
  [IpcChannel.TerminalWrite]: { request: { id: string; data: string }; response: void };
  [IpcChannel.TerminalResize]: {
    request: { id: string; cols: number; rows: number };
    response: void;
  };
  [IpcChannel.TerminalKill]: { request: { id: string }; response: void };
  /** True when the terminal (or, without an id, any terminal) runs a program besides its shell. */
  [IpcChannel.TerminalBusy]: { request: { id?: string }; response: boolean };
  /** Shows the project's page over the given area, restoring where it stopped. */
  [IpcChannel.BrowserShow]: {
    request: { cwd: string; bounds: BrowserBounds };
    response: BrowserState;
  };
  [IpcChannel.BrowserBounds]: { request: { cwd: string; bounds: BrowserBounds }; response: void };
  /** False when the address is not an http(s) one. */
  [IpcChannel.BrowserNavigate]: { request: { cwd: string; url: string }; response: boolean };
  [IpcChannel.BrowserNav]: { request: { cwd: string; action: BrowserNavAction }; response: void };
  /** Frees the page's process, keeping its address and scroll for the next show. */
  [IpcChannel.BrowserHide]: { request: { cwd: string }; response: void };
  /** Opens, switches to or closes a tab. `new` takes an optional address. False when refused (8 tabs at most). */
  [IpcChannel.BrowserTab]: {
    request: { cwd: string; action: BrowserTabAction; id?: number; url?: string };
    response: boolean;
  };
  [IpcChannel.BrowserAgentGet]: { request: void; response: boolean };
  [IpcChannel.BrowserAgentSet]: { request: { enabled: boolean }; response: void };
  [IpcChannel.ComputerGet]: { request: void; response: ComputerSettings };
  /** Changes some of the computer control settings and returns the result. */
  [IpcChannel.ComputerSet]: { request: Partial<ComputerSettings>; response: ComputerSettings };
  [IpcChannel.VisualsList]: { request: { sessionId: string }; response: Visual[] };
  /** The HTML of one visual, or null when it is gone. */
  [IpcChannel.VisualsGet]: { request: { sessionId: string; id: string }; response: string | null };
  [IpcChannel.VisualsRemove]: { request: { sessionId: string; id: string }; response: void };
  /** A loopback address that serves the visual, to open it in the browser panel. */
  [IpcChannel.VisualsViewUrl]: {
    request: { sessionId: string; id: string };
    response: string | null;
  };
  [IpcChannel.AppSetTitleBar]: { request: TitleBarColors; response: void };
  [IpcChannel.AppNotify]: { request: { title: string; body: string }; response: void };
  [IpcChannel.OrchestratorGetConfig]: {
    request: { sessionId: string };
    response: OrchestratorSessionConfig;
  };
  [IpcChannel.OrchestratorSetConfig]: {
    request: { sessionId: string; config: OrchestratorSessionConfig };
    response: void;
  };
  [IpcChannel.OrchestratorListTasks]: {
    request: { sessionId: string };
    response: OrchestratorTaskRecord[];
  };
  [IpcChannel.PreviewUrl]: {
    request: { root: string; path: string };
    response: string | null;
  };
  [IpcChannel.UpdaterGetState]: { request: void; response: UpdateState };
  [IpcChannel.UpdaterCheck]: { request: void; response: UpdateState };
  [IpcChannel.UpdaterDownload]: { request: void; response: void };
  [IpcChannel.UpdaterInstall]: { request: void; response: void };
  [IpcChannel.UpdaterOpenRelease]: { request: void; response: void };
}

/** CSS colors for the window controls drawn over Luna's top bar. */
export interface TitleBarColors {
  color: string;
  symbolColor: string;
}

export type IpcRequest<C extends keyof IpcContract> = IpcContract[C]['request'];
export type IpcResponse<C extends keyof IpcContract> = IpcContract[C]['response'];

/** API exposed to the renderer through `contextBridge`. */
export interface LunaApi {
  terminal: {
    shells(): Promise<TerminalShell[]>;
    create(request: TerminalCreateRequest): Promise<TerminalCreateResult>;
    write(id: string, data: string): Promise<void>;
    resize(id: string, cols: number, rows: number): Promise<void>;
    kill(id: string): Promise<void>;
    busy(id: string): Promise<boolean>;
    onData(listener: (event: TerminalDataEvent) => void): () => void;
    onExit(listener: (event: TerminalExitEvent) => void): () => void;
  };
  browser: {
    show(cwd: string, bounds: BrowserBounds): Promise<BrowserState>;
    setBounds(cwd: string, bounds: BrowserBounds): Promise<void>;
    navigate(cwd: string, url: string): Promise<boolean>;
    nav(cwd: string, action: BrowserNavAction): Promise<void>;
    hide(cwd: string): Promise<void>;
    tab(
      cwd: string,
      action: BrowserTabAction,
      options?: { id?: number; url?: string },
    ): Promise<boolean>;
    getAgentControl(): Promise<boolean>;
    setAgentControl(enabled: boolean): Promise<void>;
    onState(listener: (state: BrowserState) => void): () => void;
  };
  computer: {
    get(): Promise<ComputerSettings>;
    set(patch: Partial<ComputerSettings>): Promise<ComputerSettings>;
  };
  visuals: {
    list(sessionId: string): Promise<Visual[]>;
    get(sessionId: string, id: string): Promise<string | null>;
    remove(sessionId: string, id: string): Promise<void>;
    viewUrl(sessionId: string, id: string): Promise<string | null>;
    onChanged(listener: (change: VisualsChange) => void): () => void;
  };
  app: {
    getInfo(): Promise<AppInfo>;
    setTitleBar(colors: TitleBarColors): Promise<void>;
    notify(title: string, body: string): Promise<void>;
  };
  cli: {
    list(): Promise<CliSummary[]>;
  };
  dialog: {
    pickFolder(): Promise<string | null>;
  };
  workspace: {
    defaultFolder(): Promise<string>;
  };
  conversationLayout: {
    load(): Promise<ConversationLayout>;
    save(layout: ConversationLayout): Promise<void>;
  };
  fs: {
    list(root: string, dir: string): Promise<FileEntry[]>;
    read(root: string, path: string, force?: boolean): Promise<FileReadResult>;
    write(root: string, path: string, content: string): Promise<{ mtimeMs: number }>;
    stat(root: string, path: string): Promise<FileStatResult>;
  };
  git: {
    status(root: string): Promise<GitStatusResult>;
    branches(root: string): Promise<GitBranch[]>;
    switchBranch(root: string, name: string): Promise<GitActionResult>;
    createBranch(root: string, name: string): Promise<GitActionResult>;
    worktrees(root: string): Promise<GitWorktree[]>;
    addWorktree(root: string, path: string, branch: string): Promise<GitActionResult>;
    removeWorktree(root: string, path: string, force: boolean): Promise<GitActionResult>;
    init(root: string): Promise<GitActionResult>;
    diff(root: string, path: string, force?: boolean): Promise<GitDiffResult>;
  };
  plugins: {
    list(): Promise<PluginListResult>;
    /** Plugin folders found in the plugins directory that are not installed yet. */
    drafts(): Promise<PluginDraftsResult>;
    prepare(source: string, ref: string | null, opId: string): Promise<PluginPrepareResult>;
    confirm(stagingId: string): Promise<PluginActionResult>;
    cancel(target: { opId?: string; stagingId?: string }): Promise<void>;
    setEnabled(id: string, enabled: boolean): Promise<PluginActionResult>;
    update(id: string): Promise<PluginActionResult>;
    /** Asks each plugin's source whether a newer version exists. Runs only when the user asks. */
    checkUpdates(): Promise<PluginUpdatesResult>;
    uninstall(id: string, deleteData: boolean): Promise<PluginActionResult>;
    statusItems(): Promise<PluginStatusItem[]>;
    statusClick(pluginId: string, itemId: string): Promise<void>;
    contributions(): Promise<PluginContributions>;
    runCommand(pluginId: string, commandId: string): Promise<void>;
    /** Tells running plugins which folder and branch the user is looking at. */
    setProject(folder: string | null, branch: string | null): Promise<void>;
    /** Fires when a plugin starts, stops, fails or changes its status bar items. */
    onChanged(listener: () => void): () => void;
    /** Sends a message from a panel to the plugin that owns it. */
    panelMessage(pluginId: string, panelId: string, data: unknown): Promise<void>;
    /** Fires when a plugin sends a message to one of its panels. */
    onPanelPost(listener: (post: PluginPanelPost) => void): () => void;
  };
  session: {
    start(request: StartSessionRequest): Promise<{ localId: string }>;
    warm(request: StartSessionRequest): Promise<void>;
    send(localId: string, text: string, images?: ImageAttachment[]): Promise<void>;
    respondToPermission(
      localId: string,
      requestId: string,
      decision: PermissionDecision,
    ): Promise<void>;
    interrupt(localId: string): Promise<void>;
    setPermissionMode(localId: string, modeId: string): Promise<void>;
    setEffort(localId: string, effortId: string): Promise<void>;
    listCommands(localId: string): Promise<CommandInfo[]>;
    listCommandsFor(cliId: string, cwd: string): Promise<CommandInfo[]>;
    /** Plan usage of a CLI, read through a short-lived session of it. */
    usageFor(cliId: string, cwd: string): Promise<UsageInfo | null>;
    listModels(localId: string): Promise<ModelInfo[]>;
    listModelsFor(cliId: string, cwd: string): Promise<ModelInfo[]>;
    setModel(localId: string, modelId: string): Promise<void>;
    saveHandoffTranscript(content: string): Promise<{ path: string }>;
    close(localId: string): Promise<void>;
    /** Subscribes to session events; returns an unsubscribe function. */
    onEvent(listener: (envelope: SessionEnvelope) => void): () => void;
  };
  orchestrator: {
    getConfig(sessionId: string): Promise<OrchestratorSessionConfig>;
    setConfig(sessionId: string, config: OrchestratorSessionConfig): Promise<void>;
    listTasks(sessionId: string): Promise<OrchestratorTaskRecord[]>;
    onTaskChanged(listener: (task: OrchestratorTaskRecord) => void): () => void;
    onConfigChanged(listener: (event: OrchestratorConfigChangedEvent) => void): () => void;
  };
  preview: {
    url(root: string, path: string): Promise<string | null>;
  };
  updater: {
    getState(): Promise<UpdateState>;
    check(): Promise<UpdateState>;
    download(): Promise<void>;
    install(): Promise<void>;
    openRelease(): Promise<void>;
    onChanged(listener: (state: UpdateState) => void): () => void;
  };
}
