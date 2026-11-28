import type {
  AdapterCapabilities,
  CliDetection,
  PermissionModeInfo,
  SessionEvent,
} from '../adapter';

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
}

/** A CLI adapter as shown to the UI: static info plus the current detection result. */
export interface CliSummary {
  id: string;
  displayName: string;
  capabilities: AdapterCapabilities;
  permissionModes: readonly PermissionModeInfo[];
  detection: CliDetection;
}

export interface StartSessionRequest {
  cliId: string;
  cwd: string;
  permissionMode?: string;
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

export type FileStatResult = { exists: true; mtimeMs: number } | { exists: false };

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
