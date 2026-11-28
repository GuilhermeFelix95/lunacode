import type { FileReadResult } from '@luna/shared';

/** What an open file tab is doing; each value maps to a state of the approved design. */
export type FileStatus = 'loading' | 'ready' | 'binary' | 'large' | 'error';
export type DiskState = 'ok' | 'changed' | 'deleted';

export interface OpenFile {
  path: string;
  status: FileStatus;
  content: string;
  /** Text as last read from or written to disk. */
  saved: string;
  mtimeMs: number;
  readOnly: boolean;
  size: number;
  saving: boolean;
  /** Message of a failed save or read; null when there is none. */
  error: string | null;
  disk: DiskState;
  /** The editor reloaded this file because another program changed it. */
  reloaded: boolean;
}

export interface SessionTabs {
  tabs: OpenFile[];
  /** Path of the open file tab; null is the conversation. */
  active: string | null;
}

export const emptyTabs: SessionTabs = { tabs: [], active: null };

export function newFile(path: string): OpenFile {
  return {
    path,
    status: 'loading',
    content: '',
    saved: '',
    mtimeMs: 0,
    readOnly: false,
    size: 0,
    saving: false,
    error: null,
    disk: 'ok',
    reloaded: false,
  };
}

export const isDirty = (f: OpenFile): boolean => f.status === 'ready' && f.content !== f.saved;

/** Applies the result of a read to a tab. */
export function withRead(file: OpenFile, result: FileReadResult): OpenFile {
  if (result.kind === 'text') {
    return {
      ...file,
      status: 'ready',
      content: result.content,
      saved: result.content,
      mtimeMs: result.mtimeMs,
      readOnly: result.readOnly,
      error: null,
      disk: 'ok',
    };
  }
  return { ...file, status: result.kind, size: result.size, error: null };
}

/** The next active tab after closing `path`: the neighbour, or the conversation. */
export function activeAfterClose(tabs: readonly OpenFile[], closing: string): string | null {
  const i = tabs.findIndex((t) => t.path === closing);
  const next = tabs[i + 1] ?? tabs[i - 1];
  return next ? next.path : null;
}

/**
 * Decides what a changed modification time means for an open tab:
 * silent reload when there are no edits, a warning when there are.
 */
export function diskChange(file: OpenFile, onDisk: { exists: boolean; mtimeMs?: number }) {
  if (file.status !== 'ready' || file.saving) return 'none' as const;
  if (!onDisk.exists) return file.disk === 'deleted' ? ('none' as const) : ('deleted' as const);
  if (onDisk.mtimeMs === file.mtimeMs) return 'none' as const;
  if (file.disk === 'changed') return 'none' as const;
  return isDirty(file) ? ('changed' as const) : ('reload' as const);
}

export function baseName(path: string): string {
  return path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
}
