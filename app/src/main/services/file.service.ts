import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { FileEntry, FileReadResult, FileStatResult } from '@luna/shared';

/** Files above this size are not opened without the user asking for it. */
export const LARGE_FILE_BYTES = 5 * 1024 * 1024;
/** Hard limit even when the user asks to open a large file. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

/** Folders that are almost always build output or dependencies; shown muted. */
const MUTED_NAMES = new Set(['node_modules', 'dist', 'build', 'out', '.git', '.next', 'coverage']);

/**
 * File access for the explorer and the editor. Every path is relative to a
 * root (the session folder) and may never leave it.
 */
export class FileService {
  /** Resolves `relative` inside `root`, rejecting anything that escapes it. */
  resolve(root: string, relative: string): string {
    const base = path.resolve(root);
    const full = path.resolve(base, relative);
    const rel = path.relative(base, full);
    if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Path is outside the folder');
    return full;
  }

  async list(root: string, dir: string): Promise<FileEntry[]> {
    const entries = await fs.readdir(this.resolve(root, dir), { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() || e.isDirectory())
      .map((e) => ({
        name: e.name,
        kind: e.isDirectory() ? ('dir' as const) : ('file' as const),
        muted: MUTED_NAMES.has(e.name),
      }))
      .sort((a, b) =>
        a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'dir' ? -1 : 1,
      );
  }

  async read(root: string, file: string, force = false): Promise<FileReadResult> {
    const full = this.resolve(root, file);
    const stat = await fs.stat(full);
    if (stat.size > MAX_FILE_BYTES || (stat.size > LARGE_FILE_BYTES && !force)) {
      return { kind: 'large', size: stat.size };
    }
    const buffer = await fs.readFile(full);
    if (buffer.subarray(0, 8000).includes(0)) return { kind: 'binary', size: stat.size };
    return {
      kind: 'text',
      content: buffer.toString('utf8'),
      mtimeMs: stat.mtimeMs,
      readOnly: await isReadOnly(full),
    };
  }

  async write(root: string, file: string, content: string): Promise<{ mtimeMs: number }> {
    const full = this.resolve(root, file);
    await fs.writeFile(full, content, 'utf8');
    return { mtimeMs: (await fs.stat(full)).mtimeMs };
  }

  async stat(root: string, file: string): Promise<FileStatResult> {
    try {
      const info = await fs.stat(this.resolve(root, file));
      return { exists: true, mtimeMs: info.mtimeMs, isDirectory: info.isDirectory() };
    } catch {
      return { exists: false };
    }
  }
}

async function isReadOnly(full: string): Promise<boolean> {
  try {
    await fs.access(full, fs.constants.W_OK);
    return false;
  } catch {
    return true;
  }
}
