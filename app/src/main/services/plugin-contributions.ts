import {
  COMMAND_KEYBINDING,
  PLUGIN_ASSET_SCHEME,
  type PluginCommand,
  type PluginPanel,
  type PluginTheme,
} from '@luna/shared';

const ID = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/i;
const TOKEN_NAME = /^--[a-z][a-z0-9-]{0,63}$/;
/** Values stay plain CSS values: no blocks, no escapes, no functions that load things. */
const FORBIDDEN_VALUE = /[;{}<>\\@]|url\s*\(|image-set|expression|\/\*/i;
const MAX_VALUE = 200;
const MAX_LABEL = 60;
const MAX_ITEMS = 20;

type Tokens = Record<string, string>;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max;

/** A relative path that stays inside the plugin folder. */
export function isRelativeInside(p: string): boolean {
  if (/^([a-zA-Z]:|[\\/])/.test(p)) return false;
  return !p.split(/[\\/]/).includes('..');
}

/** URL a renderer can load; the main process serves it from the plugin folder only. */
export function assetUrl(pluginId: string, relativePath: string): string {
  const path = relativePath
    .split(/[\\/]/)
    .filter((s) => s && s !== '.')
    .map(encodeURIComponent)
    .join('/');
  return `${PLUGIN_ASSET_SCHEME}://${pluginId}/${path}`;
}

function parseTokens(raw: unknown): Tokens {
  const out: Tokens = {};
  if (!isObject(raw)) return out;
  for (const [name, value] of Object.entries(raw)) {
    if (!TOKEN_NAME.test(name)) continue;
    if (typeof value !== 'string' || value.length === 0 || value.length > MAX_VALUE) continue;
    if (FORBIDDEN_VALUE.test(value)) continue;
    out[name] = value.trim();
  }
  return out;
}

/** Keeps the valid themes of `contributes.themes`; an invalid entry is dropped, not fatal. */
export function parseThemes(pluginId: string, contributes: Record<string, unknown>): PluginTheme[] {
  const list = contributes['themes'];
  if (!Array.isArray(list)) return [];
  const themes: PluginTheme[] = [];
  const seen = new Set<string>();
  for (const raw of list.slice(0, MAX_ITEMS)) {
    if (!isObject(raw)) continue;
    const { id, label, css, tokens } = raw;
    if (!isText(id, 64) || !ID.test(id) || seen.has(id) || !isText(label, MAX_LABEL)) continue;
    const files = Array.isArray(css) ? css : [];
    const valid = files.filter(
      (f): f is string =>
        typeof f === 'string' && isRelativeInside(f) && f.toLowerCase().endsWith('.css'),
    );
    const t = isObject(tokens) ? tokens : {};
    seen.add(id);
    themes.push({
      pluginId,
      id,
      label: label.trim(),
      css: valid.slice(0, 5).map((f) => assetUrl(pluginId, f)),
      tokens: { light: parseTokens(t['light']), dark: parseTokens(t['dark']) },
    });
  }
  return themes;
}

/** Keeps the valid entries of `contributes.commands`. */
export function parseCommands(
  pluginId: string,
  contributes: Record<string, unknown>,
): PluginCommand[] {
  const list = contributes['commands'];
  if (!Array.isArray(list)) return [];
  const commands: PluginCommand[] = [];
  const seen = new Set<string>();
  for (const raw of list.slice(0, MAX_ITEMS)) {
    if (!isObject(raw)) continue;
    const { id, title, keybinding } = raw;
    if (!isText(id, 64) || !ID.test(id) || seen.has(id) || !isText(title, MAX_LABEL)) continue;
    seen.add(id);
    const key =
      typeof keybinding === 'string' && COMMAND_KEYBINDING.test(keybinding) ? keybinding : null;
    commands.push({ pluginId, id, title: title.trim(), keybinding: key });
  }
  return commands;
}

const MAX_PANEL_SCRIPTS = 5;

/** Normalised relative path with a matching extension, or null when it is not a valid one. */
function relativeFile(path: unknown, extension: RegExp): string | null {
  if (typeof path !== 'string' || !isRelativeInside(path) || !extension.test(path)) return null;
  const parts = path.split(/[\\/]/).filter((s) => s && s !== '.');
  return parts.length > 0 ? parts.join('/') : null;
}

/** Normalised relative path of a panel page, or null when it is not a valid one. */
export const panelFile = (path: unknown): string | null => relativeFile(path, /\.html?$/i);

/** Normalised relative path of a panel script, or null when it is not a valid one. */
export const scriptFile = (path: unknown): string | null => relativeFile(path, /\.js$/i);

/** Keeps the valid entries of `contributes.panels`: a title and an HTML page inside the plugin. */
export function parsePanels(pluginId: string, contributes: Record<string, unknown>): PluginPanel[] {
  const list = contributes['panels'];
  if (!Array.isArray(list)) return [];
  const panels: PluginPanel[] = [];
  const seen = new Set<string>();
  for (const raw of list.slice(0, MAX_ITEMS)) {
    if (!isObject(raw)) continue;
    const { id, title, html } = raw;
    const file = panelFile(html);
    if (!isText(id, 64) || !ID.test(id) || seen.has(id) || !isText(title, MAX_LABEL) || !file) {
      continue;
    }
    seen.add(id);
    panels.push({ pluginId, id, title: title.trim(), url: assetUrl(pluginId, file) });
  }
  return panels;
}

/** Script files (`panels[].scripts`) of the panels that are valid; up to 5 per panel. */
export function parsePanelScripts(contributes: Record<string, unknown>): string[] {
  const list = contributes['panels'];
  if (!Array.isArray(list)) return [];
  const valid = new Set(parsePanels('x', contributes).map((p) => p.id));
  const out = new Set<string>();
  for (const raw of list.slice(0, MAX_ITEMS)) {
    if (!isObject(raw) || typeof raw['id'] !== 'string' || !valid.has(raw['id'])) continue;
    const scripts = Array.isArray(raw['scripts']) ? raw['scripts'] : [];
    for (const s of scripts.slice(0, MAX_PANEL_SCRIPTS)) {
      const file = scriptFile(s);
      if (file) out.add(file);
    }
  }
  return [...out];
}
