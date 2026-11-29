import type {
  AdapterCapabilities,
  CliDetection,
  EffortInfo,
  PermissionModeInfo,
  SessionEvent,
} from '../adapter';

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  /** Running from source instead of a packaged build. */
  isDev: boolean;
}

/** A CLI adapter as shown to the UI: static info plus the current detection result. */
export interface CliSummary {
  id: string;
  displayName: string;
  capabilities: AdapterCapabilities;
  permissionModes: readonly PermissionModeInfo[];
  effortLevels: readonly EffortInfo[];
  detection: CliDetection;
}

export interface StartSessionRequest {
  cliId: string;
  cwd: string;
  localId?: string;
  permissionMode?: string;
  resumeSessionId?: string;
}

/** Local layout metadata; conversation contents remain in each CLI's history. */
export interface ConversationLayout {
  sessions: {
    cliId: string;
    folder: string;
    nativeSessionId?: string;
    localId: string;
    interrupted: boolean;
    permissionMode?: string;
    effort?: string;
    model?: string;
  }[];
  activeLocalId: string | null;
  onboardingComplete: boolean;
}

/** A session event tagged with the Luna-side session id it belongs to. */
export interface SessionEnvelope {
  localId: string;
  event: SessionEvent;
}

/** One row of a folder listing. `muted` marks dependency and build folders. */
export interface FileEntry {
  name: string;
  kind: 'file' | 'dir';
  muted: boolean;
}

export type FileReadResult =
  | { kind: 'text'; content: string; mtimeMs: number; readOnly: boolean }
  | { kind: 'binary'; size: number }
  | { kind: 'large'; size: number };

export type FileStatResult =
  { exists: true; mtimeMs: number; isDirectory: boolean } | { exists: false };

/** Every file call is relative to `root` (the session folder). */
export interface FilePathRequest {
  root: string;
  path: string;
}

/** One changed file. `x` is the short status: M modified, A added, D deleted, ? untracked, C conflict. */
export interface GitChange {
  path: string;
  status: 'M' | 'A' | 'D' | '?' | 'C';
  added: number | null;
  removed: number | null;
}

export type GitStatusResult =
  | { state: 'no-git' }
  | { state: 'no-repo' }
  | {
      state: 'ok';
      /** Branch name; null when HEAD is detached. */
      branch: string | null;
      /** Short commit hash of HEAD; null before the first commit. */
      head: string | null;
      upstream: string | null;
      merging: boolean;
      changes: GitChange[];
    };

export interface GitBranch {
  name: string;
  current: boolean;
  /** Unix time (seconds) of the last commit on the branch. */
  when: number;
}

export interface GitWorktree {
  path: string;
  branch: string | null;
  /** The folder of the current session. */
  current: boolean;
  changed: number;
}

export type GitActionResult =
  | { ok: true }
  | { ok: false; reason: 'would-overwrite'; files: string[] }
  | { ok: false; reason: 'invalid' | 'exists' | 'dirty' | 'failed'; message: string };

export type GitDiffResult =
  | { kind: 'text'; patch: string }
  | { kind: 'empty' }
  | { kind: 'binary' }
  | { kind: 'large'; lines: number };

/** Version of the plugin API this Luna build offers. A plugin with a newer `apiVersion` is refused. */
export const PLUGIN_API_VERSION = 1;

export type PluginErrorCode =
  | 'git-missing'
  | 'clone-failed'
  | 'invalid-source'
  | 'invalid-manifest'
  | 'api-too-new'
  | 'already-installed'
  | 'cancelled'
  | 'not-found'
  | 'needs-newer-luna'
  | 'update-failed'
  | 'folder-unreadable'
  | 'folder-too-large';

/** `needs-newer-luna` stays off until Luna is updated; `failed` means its process stopped unexpectedly. */
export type PluginState = 'enabled' | 'disabled' | 'needs-newer-luna' | 'failed';

/** A theme a plugin contributes. `css` holds ready-to-load `luna-plugin://` URLs. */
export interface PluginTheme {
  pluginId: string;
  id: string;
  label: string;
  css: string[];
  tokens: { light: Record<string, string>; dark: Record<string, string> };
}

/** A command a running plugin offers to the command palette. */
export interface PluginCommand {
  pluginId: string;
  id: string;
  title: string;
  /** Validated shortcut such as `Ctrl+Alt+R`, or null. */
  keybinding: string | null;
}

/** A tab a plugin adds to the side panel; its page is shown in an isolated frame. */
export interface PluginPanel {
  pluginId: string;
  id: string;
  title: string;
  url: string;
}

export interface PluginContributions {
  themes: PluginTheme[];
  commands: PluginCommand[];
  panels: PluginPanel[];
}

/** A message a plugin sent to one of its panels. */
export interface PluginPanelPost {
  pluginId: string;
  panelId: string;
  data: unknown;
}

/** A status bar item a running plugin put on the right side of the status bar. */
export interface PluginStatusItem {
  pluginId: string;
  id: string;
  text: string;
  tooltip: string | null;
  clickable: boolean;
  icon: string | null;
}

/** The fixed list a plugin can pick from in `categories`; none of them means "Other". */
export const PLUGIN_CATEGORIES = [
  'theme',
  'productivity',
  'git',
  'editor',
  'agents',
  'utilities',
] as const;
export type PluginCategory = (typeof PLUGIN_CATEGORIES)[number];

export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  description: string | null;
  categories: PluginCategory[];
  /** The address it was installed from. */
  repo: string;
  ref: string | null;
  /** Short commit hash. */
  commit: string;
  state: PluginState;
  minLunaVersion: string;
}

/** What the trust step shows before a clone is kept. */
export interface PluginPreview {
  stagingId: string;
  id: string;
  name: string;
  version: string;
  apiVersion: number;
  repo: string;
  commit: string;
}

export type PluginPrepareResult =
  { ok: true; preview: PluginPreview } | { ok: false; code: PluginErrorCode; message: string };

export type PluginActionResult =
  { ok: true } | { ok: false; code: PluginErrorCode; message: string };

/** `unknown` means the source could not be reached or read; nothing is claimed about it. */
export type PluginUpdateStatus = 'available' | 'current' | 'unknown';

export type PluginUpdatesResult =
  | { ok: true; statuses: Record<string, PluginUpdateStatus> }
  | { ok: false; code: PluginErrorCode; message: string };

/** A plugin folder written straight into the plugins directory, not installed yet. */
export interface PluginDraft {
  id: string;
  name: string;
  version: string;
  path: string;
}

export interface PluginDraftsResult {
  /** Where Luna keeps plugins; the place an agent writes a new one. */
  dir: string;
  /** The plugin guide an agent should read before writing a plugin. */
  docs: string;
  drafts: PluginDraft[];
}

export type PluginListResult =
  { ok: true; plugins: PluginInfo[] } | { ok: false; code: PluginErrorCode; message: string };

/** A shell Luna found on the user's PATH. */
export interface TerminalShell {
  id: string;
  name: string;
}

export interface TerminalCreateRequest {
  cwd: string;
  /** Falls back to the first detected shell. */
  shellId?: string;
  cols: number;
  rows: number;
}

export interface TerminalCreateResult {
  id: string;
  shellName: string;
}

/** Terminal output. Its content is never logged. */
export interface TerminalDataEvent {
  id: string;
  data: string;
}

export interface TerminalExitEvent {
  id: string;
  exitCode: number;
}

/** Pixels of the renderer area a browser view is drawn over. */
export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How much computer control holds back: nothing, the usual protections, or a tight allowlist. */
export type ComputerLevel = 'open' | 'balanced' | 'strict';

/** The user's choices for agents controlling the whole desktop. */
export interface ComputerSettings {
  enabled: boolean;
  level: ComputerLevel;
  /** True once the first-run notice was shown. */
  noticeSeen: boolean;
}

/** A page an agent showed in Luna Visuals (a mockup, a diagram...). The HTML is read on demand. */
export interface Visual {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

/** Pushed when an agent shows, replaces or removes a visual of a session. */
export interface VisualsChange {
  sessionId: string;
  /** Set when a visual was shown or replaced, so the panel can open it. */
  shown?: string;
}

/** One tab of a project's browser panel. */
export interface BrowserTab {
  id: number;
  title: string;
  url: string;
}

/** What the browser toolbar shows for a project's page. */
export interface BrowserState {
  cwd: string;
  tabs: BrowserTab[];
  activeTab: number;
  url: string;
  title: string;
  canGoBack: boolean;
  canGoForward: boolean;
  loading: boolean;
  /** True when the last navigation failed. */
  failed: boolean;
}

export type BrowserTabAction = 'new' | 'select' | 'close';

export type BrowserNavAction = 'back' | 'forward' | 'reload';
