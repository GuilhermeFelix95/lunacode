import { promises as fs } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { PLUGIN_ASSET_SCHEME } from '@luna/shared';

/** Only what a theme needs. Code and data files are never served; HTML and JS only as declared panel files. */
export const ASSET_TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

export interface ResolvedAsset {
  file: string;
  contentType: string;
  /** True for a declared panel page or script, which gets its own, stricter policy. */
  panel: boolean;
}

/**
 * Maps `luna-plugin://<id>/<path>` to a file inside that plugin's folder, or null. `isActive`
 * says whether the plugin is installed and enabled. Symlinks and `..` cannot leave the folder.
 */
export async function resolvePluginAsset(
  pluginsDir: string,
  url: string,
  isActive: (id: string) => Promise<boolean>,
  isPanelFile: (id: string, relativePath: string) => Promise<boolean> = async () => false,
): Promise<ResolvedAsset | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== `${PLUGIN_ASSET_SCHEME}:`) return null;
  const id = parsed.hostname;
  const extension = extname(parsed.pathname).toLowerCase();
  const isPage = extension === '.html' || extension === '.htm';
  const isScript = extension === '.js';
  const panel = isPage || isScript;
  const contentType = isPage ? 'text/html' : isScript ? 'text/javascript' : ASSET_TYPES[extension];
  if (!id || !contentType || id.startsWith('.')) return null;
  let relative: string;
  try {
    relative = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
  } catch {
    return null;
  }
  if (!relative || relative.split(/[\\/]/).includes('..') || /^[a-zA-Z]:/.test(relative)) {
    return null;
  }
  if (!(await isActive(id))) return null;
  if (panel && !(await isPanelFile(id, relative))) return null;
  try {
    const base = await fs.realpath(join(pluginsDir, id));
    const file = await fs.realpath(join(base, relative));
    if (!file.startsWith(base + sep)) return null;
    if (!(await fs.stat(file)).isFile()) return null;
    return { file, contentType, panel };
  } catch {
    return null;
  }
}
