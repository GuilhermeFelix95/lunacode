import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { isAbsolute, join } from 'node:path';

export const FOLDER_MAX_FILES = 2000;
export const FOLDER_MAX_BYTES = 50 * 1024 * 1024;
const SKIPPED_DIRS = new Set(['.git', 'node_modules']);

export type FolderCopy = { ok: true; fingerprint: string } | { ok: false; reason: 'too-large' };

/** True when `source` is an absolute path to an existing folder. Relative paths never count. */
export async function isLocalFolder(source: string): Promise<boolean> {
  if (!isAbsolute(source)) return false;
  try {
    return (await fs.stat(source)).isDirectory();
  } catch {
    return false;
  }
}

/** A local folder that is not a Git repository: Luna copies it. A repository is cloned instead. */
export async function isPlainFolder(source: string): Promise<boolean> {
  if (!(await isLocalFolder(source))) return false;
  try {
    await fs.stat(join(source, '.git'));
    return false;
  } catch {
    return true;
  }
}

/**
 * Copies a plugin folder into `dest`. Symbolic links, `.git` and `node_modules` are left out, and a
 * folder with too many files or bytes is refused (a wrong pick such as a whole drive stops early).
 * With `dest` null nothing is written and only the fingerprint is computed. The fingerprint is a hash of the copied paths and contents, so the user can tell versions apart.
 */
export async function copyPluginFolder(source: string, dest: string | null): Promise<FolderCopy> {
  const hash = createHash('sha256');
  let files = 0;
  let bytes = 0;

  async function walk(rel: string): Promise<boolean> {
    const entries = await fs.readdir(join(source, rel), { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    if (dest) await fs.mkdir(join(dest, rel), { recursive: true });
    for (const entry of entries) {
      const path = join(rel, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (SKIPPED_DIRS.has(entry.name)) continue;
        if (!(await walk(path))) return false;
      } else if (entry.isFile()) {
        const data = await fs.readFile(join(source, path));
        files += 1;
        bytes += data.length;
        if (files > FOLDER_MAX_FILES || bytes > FOLDER_MAX_BYTES) return false;
        hash.update(path.split('\\').join('/')).update('\0').update(data).update('\0');
        if (dest) await fs.writeFile(join(dest, path), data);
      }
    }
    return true;
  }

  if (!(await walk(''))) return { ok: false, reason: 'too-large' };
  return { ok: true, fingerprint: hash.digest('hex').slice(0, 12) };
}
