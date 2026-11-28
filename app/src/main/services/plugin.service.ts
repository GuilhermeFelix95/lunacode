import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';
import {
  PLUGIN_API_VERSION,
  type PluginActionResult,
  type PluginDraft,
  type PluginDraftsResult,
  type PluginContributions,
  type PluginErrorCode,
  type PluginInfo,
  type PluginListResult,
  type PluginPrepareResult,
  type PluginUpdatesResult,
  type PluginUpdateStatus,
} from '@luna/shared';
import {
  assetUrl,
  panelFile,
  parseCommands,
  parsePanels,
  parsePanelScripts,
  scriptFile,
  parseThemes,
} from './plugin-contributions';
import { copyPluginFolder, isLocalFolder, isPlainFolder } from './plugin-folder';
import { compareVersions, parseManifest, type PluginManifest } from './plugin-manifest';

interface RegistryEntry {
  repo: string;
  ref: string | null;
  commit: string;
  enabled: boolean;
}

interface Staged {
  dir: string;
  repo: string;
  ref: string | null;
  commit: string;
  manifest: PluginManifest;
}

export interface PluginLaunch {
  id: string;
  /** Absolute path of the plugin's Node entry file. */
  entry: string;
  cwd: string;
  dataDir: string;
}

type Fail = { ok: false; code: PluginErrorCode; message: string };

const fail = (code: PluginErrorCode, message: string): Fail => ({ ok: false, code, message });

const SHORT_COMMIT = 12;

/**
 * Installs plugins as Git checkouts under `<root>/plugins`. Cloning runs the user's own `git`
 * from the PATH, only when the user asks; Luna handles no credentials and makes no other network call.
 */
export class PluginService {
  private readonly plugins: string;
  private readonly staging: string;
  private readonly registryFile: string;
  private readonly data: string;
  private readonly clones = new Map<string, AbortController>();
  private readonly staged = new Map<string, Staged>();
  private lock: Promise<unknown> = Promise.resolve();

  constructor(
    root: string,
    private readonly lunaVersion: string,
  ) {
    this.plugins = join(root, 'plugins');
    this.staging = join(this.plugins, '.staging');
    this.registryFile = join(root, 'plugins.json');
    this.data = join(root, 'plugin-data');
  }

  /** Runs `job` after every earlier mutation finished, so the registry file is never raced. */
  private serial<T>(job: () => Promise<T>): Promise<T> {
    const next = this.lock.then(job, job);
    this.lock = next.catch(() => undefined);
    return next;
  }

  async list(): Promise<PluginListResult> {
    try {
      await fs.mkdir(this.plugins, { recursive: true });
      const registry = await this.readRegistry();
      const plugins: PluginInfo[] = [];
      for (const [id, entry] of Object.entries(registry)) {
        const manifest = await this.readManifest(join(this.plugins, id));
        if (!manifest || manifest.id !== id) continue;
        plugins.push(this.toInfo(manifest, entry));
      }
      plugins.sort((a, b) => a.name.localeCompare(b.name));
      return { ok: true, plugins };
    } catch {
      return fail('folder-unreadable', 'The plugins folder could not be read.');
    }
  }

  /** Keeps a copy of the plugin guide beside the plugins, for an agent asked to write one. */
  async installDocs(text: string): Promise<void> {
    try {
      const file = this.docsFile;
      const current = await fs.readFile(file, 'utf8').catch(() => null);
      if (current === text) return;
      await fs.mkdir(join(file, '..'), { recursive: true });
      await fs.writeFile(file, text, 'utf8');
    } catch {
      // The guide is a convenience; plugins work without it.
    }
  }

  private get docsFile(): string {
    return join(this.plugins, '.docs', 'plugins.md');
  }

  /** Folders in the plugins directory that hold a valid manifest but are not installed yet. */
  async drafts(): Promise<PluginDraftsResult> {
    try {
      await fs.mkdir(this.plugins, { recursive: true });
      const registry = await this.readRegistry();
      const drafts: PluginDraft[] = [];
      for (const entry of await fs.readdir(this.plugins, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith('.') || registry[entry.name]) continue;
        const manifest = await this.readManifest(join(this.plugins, entry.name));
        if (!manifest || manifest.id !== entry.name) continue;
        drafts.push({
          id: manifest.id,
          name: manifest.name,
          version: manifest.version,
          path: join(this.plugins, entry.name),
        });
      }
      drafts.sort((a, b) => a.name.localeCompare(b.name));
      return { dir: this.plugins, docs: this.docsFile, drafts };
    } catch {
      return { dir: this.plugins, docs: this.docsFile, drafts: [] };
    }
  }

  /** Clones into a staging folder and reads the manifest, without installing anything yet. */
  async prepare(source: string, ref: string | null, opId: string): Promise<PluginPrepareResult> {
    const folder = source.trim();
    const draft = (await this.drafts()).drafts.some((d) => d.path === folder);
    const input = (await isPlainFolder(folder))
      ? ({ ok: true, url: folder, ref: null } as const)
      : normalizeSource(source, ref);
    if (!input.ok) return input;
    const result = await this.cloneToStaging(input.url, input.ref, opId, draft);
    if (!result.ok) return result;
    const { stagingId, staged } = result;
    const { manifest } = staged;
    if (manifest.apiVersion > PLUGIN_API_VERSION) {
      await this.discard(stagingId);
      return fail('api-too-new', `This plugin needs API ${manifest.apiVersion}.`);
    }
    if ((await this.readRegistry())[manifest.id]) {
      await this.discard(stagingId);
      return fail('already-installed', `${manifest.id} is already installed.`);
    }
    return {
      ok: true,
      preview: {
        stagingId,
        id: manifest.id,
        name: manifest.name,
        version: manifest.version,
        apiVersion: manifest.apiVersion,
        repo: staged.repo,
        commit: staged.commit.slice(0, SHORT_COMMIT),
      },
    };
  }

  /** Keeps a prepared clone: this is the user's confirmation of the trust step. */
  confirm(stagingId: string): Promise<PluginActionResult> {
    return this.serial(async () => {
      const staged = this.staged.get(stagingId);
      if (!staged) return fail('not-found', 'This installation is no longer pending.');
      const { manifest } = staged;
      const registry = await this.readRegistry();
      if (registry[manifest.id]) {
        await this.discard(stagingId);
        return fail('already-installed', `${manifest.id} is already installed.`);
      }
      try {
        await fs.rm(join(staged.dir, '.git'), { recursive: true, force: true });
        // An unregistered folder with this id is the agent's draft: the verified copy replaces it.
        await fs.rm(join(this.plugins, manifest.id), { recursive: true, force: true });
        await fs.rename(staged.dir, join(this.plugins, manifest.id));
      } catch {
        await this.discard(stagingId);
        return fail('clone-failed', 'The plugin could not be saved.');
      }
      this.staged.delete(stagingId);
      registry[manifest.id] = {
        repo: staged.repo,
        ref: staged.ref,
        commit: staged.commit,
        enabled: this.supported(manifest),
      };
      await this.writeRegistry(registry);
      return { ok: true };
    });
  }

  /** Stops a running clone, or drops a prepared one the user declined. */
  async cancel(target: { opId?: string; stagingId?: string }): Promise<void> {
    if (target.opId) this.clones.get(target.opId)?.abort();
    if (target.stagingId) await this.discard(target.stagingId);
  }

  /** What the runtime needs to start a plugin; null unless it is enabled, supported and has code. */
  async launchOf(id: string): Promise<PluginLaunch | null> {
    try {
      const entry = (await this.readRegistry())[id];
      const dir = join(this.plugins, id);
      const manifest = entry?.enabled ? await this.readManifest(dir) : null;
      if (!manifest || manifest.id !== id || !manifest.main || !this.supported(manifest)) {
        return null;
      }
      return { id, entry: join(dir, manifest.main), cwd: dir, dataDir: join(this.data, id) };
    } catch {
      return null;
    }
  }

  /** Folder that holds the installed plugins; the asset protocol serves files from it. */
  get pluginsDir(): string {
    return this.plugins;
  }

  /** True when the plugin is installed, enabled and supported by this Luna. */
  async isActive(id: string): Promise<boolean> {
    try {
      const entry = (await this.readRegistry())[id];
      const manifest = entry?.enabled ? await this.readManifest(join(this.plugins, id)) : null;
      return manifest !== null && manifest.id === id && this.supported(manifest);
    } catch {
      return false;
    }
  }

  /** Themes and commands declared by every active plugin, whether or not its code is running. */
  async contributions(): Promise<PluginContributions> {
    const result: PluginContributions = { themes: [], commands: [], panels: [] };
    try {
      for (const id of Object.keys(await this.readRegistry())) {
        if (!(await this.isActive(id))) continue;
        const manifest = await this.readManifest(join(this.plugins, id));
        if (!manifest) continue;
        result.themes.push(...parseThemes(id, manifest.contributes));
        result.commands.push(...parseCommands(id, manifest.contributes));
        result.panels.push(...parsePanels(id, manifest.contributes));
      }
    } catch {
      return { themes: [], commands: [], panels: [] };
    }
    return result;
  }

  /** True when `relativePath` is a panel page or a panel script this active plugin declared. */
  async isPanelFile(id: string, relativePath: string): Promise<boolean> {
    if (!(await this.isActive(id))) return false;
    const manifest = await this.readManifest(join(this.plugins, id));
    if (!manifest) return false;
    const page = panelFile(relativePath);
    if (page !== null) {
      return parsePanels(id, manifest.contributes).some((p) => p.url === assetUrl(id, page));
    }
    const script = scriptFile(relativePath);
    return script !== null && parsePanelScripts(manifest.contributes).includes(script);
  }

  /** Launch info for every plugin that should be running now. */
  async launches(): Promise<PluginLaunch[]> {
    try {
      const ids = Object.keys(await this.readRegistry());
      const all = await Promise.all(ids.map((id) => this.launchOf(id)));
      return all.filter((l): l is PluginLaunch => l !== null);
    } catch {
      return [];
    }
  }

  setEnabled(id: string, enabled: boolean): Promise<PluginActionResult> {
    return this.serial(async () => {
      const registry = await this.readRegistry();
      const entry = registry[id];
      const manifest = entry && (await this.readManifest(join(this.plugins, id)));
      if (!entry || !manifest) return fail('not-found', 'This plugin is not installed.');
      if (enabled && !this.supported(manifest)) {
        return fail('needs-newer-luna', `It needs Luna ${manifest.minLunaVersion} or newer.`);
      }
      entry.enabled = enabled;
      await this.writeRegistry(registry);
      return { ok: true };
    });
  }

  /** Fetches the pinned ref again into staging, then swaps it in; on any failure nothing changes. */
  update(id: string): Promise<PluginActionResult> {
    return this.serial(async () => {
      const registry = await this.readRegistry();
      const entry = registry[id];
      if (!entry) return fail('not-found', 'This plugin is not installed.');
      const result = await this.cloneToStaging(entry.repo, entry.ref, `update:${id}`);
      if (!result.ok) {
        return result.code === 'git-missing' || result.code === 'cancelled'
          ? result
          : fail('update-failed', result.message);
      }
      const { stagingId, staged } = result;
      const { manifest } = staged;
      if (manifest.id !== id || manifest.apiVersion > PLUGIN_API_VERSION) {
        await this.discard(stagingId);
        return fail('update-failed', 'The new version is not compatible.');
      }
      const target = join(this.plugins, id);
      const old = join(this.staging, `old-${randomUUID()}`);
      try {
        await fs.rm(join(staged.dir, '.git'), { recursive: true, force: true });
        await fs.rename(target, old);
        try {
          await fs.rename(staged.dir, target);
        } catch (error) {
          await fs.rename(old, target);
          throw error;
        }
      } catch {
        await this.discard(stagingId);
        return fail('update-failed', 'The new version could not be saved.');
      }
      this.staged.delete(stagingId);
      await fs.rm(old, { recursive: true, force: true });
      entry.commit = staged.commit;
      if (!this.supported(manifest)) entry.enabled = false;
      await this.writeRegistry(registry);
      return { ok: true };
    });
  }

  /**
   * Asks each plugin's source whether it changed. A folder is re-read; a repository is asked with
   * `git ls-remote` (the user's own git). Only runs when the user asks.
   */
  async checkUpdates(): Promise<PluginUpdatesResult> {
    try {
      const registry = await this.readRegistry();
      const statuses: Record<string, PluginUpdateStatus> = {};
      await Promise.all(
        Object.entries(registry).map(async ([id, entry]) => {
          statuses[id] = await checkEntry(entry).catch(() => 'unknown' as const);
        }),
      );
      return { ok: true, statuses };
    } catch {
      return fail('folder-unreadable', 'The plugins could not be read.');
    }
  }

  /** Removes the code; config and saved data stay unless `deleteData` is set. */
  uninstall(id: string, deleteData: boolean): Promise<PluginActionResult> {
    return this.serial(async () => {
      const registry = await this.readRegistry();
      if (!registry[id]) return fail('not-found', 'This plugin is not installed.');
      try {
        await fs.rm(join(this.plugins, id), { recursive: true, force: true });
        if (deleteData) await fs.rm(join(this.data, id), { recursive: true, force: true });
      } catch {
        return fail('folder-unreadable', 'The plugin folder could not be removed.');
      }
      delete registry[id];
      await this.writeRegistry(registry);
      return { ok: true };
    });
  }

  private supported(manifest: PluginManifest): boolean {
    return compareVersions(manifest.minLunaVersion, this.lunaVersion) <= 0;
  }

  private toInfo(manifest: PluginManifest, entry: RegistryEntry): PluginInfo {
    return {
      id: manifest.id,
      name: manifest.name,
      version: manifest.version,
      description: manifest.description,
      categories: manifest.categories,
      repo: entry.repo,
      ref: entry.ref,
      commit: entry.commit.slice(0, SHORT_COMMIT),
      minLunaVersion: manifest.minLunaVersion,
      state: !this.supported(manifest)
        ? 'needs-newer-luna'
        : entry.enabled
          ? 'enabled'
          : 'disabled',
    };
  }

  private async cloneToStaging(
    url: string,
    ref: string | null,
    opId: string,
    draft = false,
  ): Promise<{ ok: true; stagingId: string; staged: Staged } | Fail> {
    const stagingId = randomUUID();
    const dir = join(this.staging, stagingId);
    const controller = new AbortController();
    this.clones.set(opId, controller);
    try {
      await fs.mkdir(this.staging, { recursive: true });
      const local = await isPlainFolder(url);
      if (local && !draft && this.overlapsPlugins(url)) {
        return fail('invalid-source', 'Choose the plugin folder itself, not Luna data.');
      }
      const cloned = local
        ? await this.copyFolder(url, dir)
        : await cloneRepo(url, ref, dir, controller.signal);
      if (!cloned.ok) {
        await fs.rm(dir, { recursive: true, force: true });
        return cloned;
      }
      const manifest = await this.readManifest(dir);
      if (!manifest) {
        await fs.rm(dir, { recursive: true, force: true });
        return fail('invalid-manifest', 'This repository has no valid plugin.json.');
      }
      const staged: Staged = { dir, repo: url, ref, commit: cloned.commit, manifest };
      this.staged.set(stagingId, staged);
      return { ok: true, stagingId, staged };
    } catch {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
      return fail('clone-failed', 'The plugin could not be downloaded.');
    } finally {
      this.clones.delete(opId);
    }
  }

  private overlapsPlugins(folder: string): boolean {
    const inside = (a: string, b: string): boolean => {
      const r = relative(a, b);
      return r === '' || (!r.startsWith('..') && !isAbsolute(r));
    };
    return inside(folder, this.plugins) || inside(this.plugins, folder);
  }

  private async copyFolder(
    source: string,
    dir: string,
  ): Promise<{ ok: true; commit: string } | Fail> {
    const copy = await copyPluginFolder(source, dir);
    if (!copy.ok) return fail('folder-too-large', 'The folder is too large to be a plugin.');
    return { ok: true, commit: copy.fingerprint };
  }

  private async discard(stagingId: string): Promise<void> {
    const staged = this.staged.get(stagingId);
    this.staged.delete(stagingId);
    if (staged) await fs.rm(staged.dir, { recursive: true, force: true }).catch(() => undefined);
  }

  private async readManifest(dir: string): Promise<PluginManifest | null> {
    try {
      return parseManifest(JSON.parse(await fs.readFile(join(dir, 'plugin.json'), 'utf8')));
    } catch {
      return null;
    }
  }

  private async readRegistry(): Promise<Record<string, RegistryEntry>> {
    try {
      const raw = JSON.parse(await fs.readFile(this.registryFile, 'utf8')) as {
        plugins?: Record<string, RegistryEntry>;
      };
      return raw.plugins ?? {};
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
      throw error;
    }
  }

  private async writeRegistry(plugins: Record<string, RegistryEntry>): Promise<void> {
    const tmp = `${this.registryFile}.tmp`;
    await fs.mkdir(join(this.registryFile, '..'), { recursive: true });
    await fs.writeFile(tmp, JSON.stringify({ version: 1, plugins }, null, 2), 'utf8');
    await fs.rename(tmp, this.registryFile);
  }
}

const SHORTHAND = /^[\w.-]+\/[\w.-]+$/;
const REF = /^\w[\w./-]*$/;

/**
 * Turns what the user typed into a clone address. `owner/repo` means GitHub. Anything that could be
 * read as a git option, or that carries a user name or token, is refused.
 */
export function normalizeSource(
  source: string,
  ref: string | null,
): { ok: true; url: string; ref: string | null } | Fail {
  const text = source.trim();
  const cleanRef = ref?.trim() || null;
  if (!text || /\s/.test(text) || text.startsWith('-') || /^ext::/i.test(text)) {
    return fail('invalid-source', 'Enter a repository address.');
  }
  if (cleanRef !== null && !REF.test(cleanRef)) {
    return fail('invalid-source', 'The ref is not valid.');
  }
  if (SHORTHAND.test(text) && !/^\.{1,2}\//.test(text)) {
    return { ok: true, url: `https://github.com/${text.replace(/\.git$/, '')}.git`, ref: cleanRef };
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    try {
      const u = new URL(text);
      if (u.username || u.password) {
        return fail('invalid-source', 'Do not put a user name or token in the address.');
      }
    } catch {
      return fail('invalid-source', 'The address is not valid.');
    }
  }
  return { ok: true, url: text, ref: cleanRef };
}

const FULL_HASH = /^[0-9a-f]{40}$/i;
const CHECK_TIMEOUT_MS = 20_000;

async function checkEntry(entry: RegistryEntry): Promise<PluginUpdateStatus> {
  if (await isLocalFolder(entry.repo)) {
    if (await isPlainFolder(entry.repo)) {
      const copy = await copyPluginFolder(entry.repo, null);
      if (!copy.ok) return 'unknown';
      return copy.fingerprint === entry.commit ? 'current' : 'available';
    }
  }
  if (entry.ref && FULL_HASH.test(entry.ref)) return 'current';
  const target = entry.ref ?? 'HEAD';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  try {
    const run = await git(
      process.cwd(),
      ['ls-remote', '--', entry.repo, target, `${target}^{}`],
      controller.signal,
    );
    if (run.code !== 0) return 'unknown';
    const lines = run.stdout.split(/\r?\n/).filter(Boolean);
    const line = lines.find((l) => l.endsWith('^{}')) ?? lines[0];
    const hash = line?.split(/\s/)[0] ?? '';
    if (!FULL_HASH.test(hash)) return 'unknown';
    return hash === entry.commit ? 'current' : 'available';
  } finally {
    clearTimeout(timer);
  }
}

interface GitRun {
  stdout: string;
  code: number | null;
  missing: boolean;
  aborted: boolean;
}

function git(cwd: string, args: string[], signal?: AbortSignal): Promise<GitRun> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['-c', 'protocol.ext.allow=never', ...args],
      {
        cwd,
        signal,
        windowsHide: true,
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0' },
      },
      (error, stdout) => {
        const err = error as (NodeJS.ErrnoException & { code?: number | string }) | null;
        if (!err) return resolve({ stdout, code: 0, missing: false, aborted: false });
        resolve({
          stdout,
          code: typeof err.code === 'number' ? err.code : 1,
          missing: err.code === 'ENOENT',
          aborted: err.name === 'AbortError',
        });
      },
    );
  });
}

async function cloneRepo(
  url: string,
  ref: string | null,
  dir: string,
  signal: AbortSignal,
): Promise<{ ok: true; commit: string } | Fail> {
  const clone = await git(
    join(dir, '..'),
    ['clone', '--quiet', ...(ref ? [] : ['--depth', '1']), '--', url, dir],
    signal,
  );
  if (clone.aborted) return fail('cancelled', 'The installation was cancelled.');
  if (clone.missing) return fail('git-missing', 'Git was not found in your PATH.');
  if (clone.code !== 0) return fail('clone-failed', 'The repository could not be cloned.');
  if (ref) {
    const checkout = await git(dir, ['checkout', '--quiet', '--detach', ref, '--'], signal);
    if (checkout.aborted) return fail('cancelled', 'The installation was cancelled.');
    if (checkout.code !== 0) return fail('clone-failed', 'The ref was not found.');
  }
  const head = await git(dir, ['rev-parse', 'HEAD'], signal);
  const commit = head.stdout.trim();
  if (head.code !== 0 || !commit) return fail('clone-failed', 'The commit could not be read.');
  return { ok: true, commit };
}
