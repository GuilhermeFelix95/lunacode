import { PLUGIN_CATEGORIES, type PluginCategory } from '@luna/shared';

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  apiVersion: number;
  minLunaVersion: string;
  description: string | null;
  categories: PluginCategory[];
  main: string | null;
  contributes: Record<string, unknown>;
}

const ID_PATTERN = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const VERSION_PATTERN = /^\d+(?:\.\d+){0,2}(?:[-+].*)?$/;

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** Validates the parsed `plugin.json`; returns null when it does not follow the spec. */
export function parseManifest(raw: unknown): PluginManifest | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  const { id, name, version, minLunaVersion, apiVersion, description, main, contributes } = m;
  const { categories } = m;
  if (!isText(id) || !ID_PATTERN.test(id) || id.length > 64) return null;
  if (!isText(name) || !isText(version) || !VERSION_PATTERN.test(version)) return null;
  if (!isText(minLunaVersion) || !VERSION_PATTERN.test(minLunaVersion)) return null;
  if (typeof apiVersion !== 'number' || !Number.isInteger(apiVersion) || apiVersion < 1) {
    return null;
  }
  if (description !== undefined && typeof description !== 'string') return null;
  if (categories !== undefined && !Array.isArray(categories)) return null;
  if (main !== undefined && (!isText(main) || !isInsideFolder(main))) return null;
  if (
    contributes !== undefined &&
    (typeof contributes !== 'object' || contributes === null || Array.isArray(contributes))
  ) {
    return null;
  }
  return {
    id,
    name,
    version,
    apiVersion,
    minLunaVersion,
    description: description ?? null,
    categories: knownCategories(categories),
    main: main ?? null,
    contributes: (contributes as Record<string, unknown> | undefined) ?? {},
  };
}

/** Keeps the categories Luna knows, once each; unknown names are ignored. */
function knownCategories(raw: unknown): PluginCategory[] {
  if (!Array.isArray(raw)) return [];
  return PLUGIN_CATEGORIES.filter((c) => raw.includes(c));
}

/** A relative path that stays inside the plugin folder. */
function isInsideFolder(p: string): boolean {
  if (/^([a-zA-Z]:|[\\/])/.test(p)) return false;
  return !p.split(/[\\/]/).includes('..');
}

/** Compares `major.minor.patch`; a missing part counts as 0 and a suffix is ignored. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string): number[] => {
    const nums = (v.split(/[-+]/)[0] ?? '').split('.').map(Number);
    return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) {
    const [p, q] = [x[i] ?? 0, y[i] ?? 0];
    if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
}
