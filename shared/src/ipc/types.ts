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
