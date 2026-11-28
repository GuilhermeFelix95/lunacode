import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { compareVersions, parseManifest } from './plugin-manifest';
import { PluginService, normalizeSource } from './plugin.service';

const manifest = {
  id: 'branch-badge',
  name: 'Branch badge',
  version: '0.3.0',
  apiVersion: 1,
  minLunaVersion: '0.1.0',
};

describe('parseManifest', () => {
  it('accepts a minimal manifest', () => {
    expect(parseManifest(manifest)).toMatchObject({ id: 'branch-badge', main: null });
  });

  it('keeps known categories once each and ignores the rest', () => {
    expect(parseManifest(manifest)?.categories).toEqual([]);
    const parsed = parseManifest({ ...manifest, categories: ['git', 'nope', 'theme', 'git'] });
    expect(parsed?.categories).toEqual(['theme', 'git']);
    expect(parseManifest({ ...manifest, categories: 'theme' })).toBeNull();
  });

  it('rejects bad ids, missing fields and entry files outside the folder', () => {
    expect(parseManifest({ ...manifest, id: '../x' })).toBeNull();
    expect(parseManifest({ ...manifest, id: 'Upper' })).toBeNull();
    expect(parseManifest({ ...manifest, apiVersion: 0 })).toBeNull();
    expect(parseManifest({ ...manifest, minLunaVersion: undefined })).toBeNull();
    expect(parseManifest({ ...manifest, main: '../evil.js' })).toBeNull();
    expect(parseManifest({ ...manifest, main: 'C:\\evil.js' })).toBeNull();
    expect(parseManifest([])).toBeNull();
  });
});

describe('compareVersions', () => {
  it('orders versions', () => {
    expect(compareVersions('0.1.0', '0.2.0')).toBe(-1);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
    expect(compareVersions('2.0.1', '1.9.9')).toBe(1);
  });
});

describe('normalizeSource', () => {
  it('expands owner/repo to GitHub', () => {
    expect(normalizeSource('owner/repo', null)).toEqual({
      ok: true,
      url: 'https://github.com/owner/repo.git',
      ref: null,
    });
  });

  it('refuses options, spaces, helpers, tokens and odd refs', () => {
    for (const bad of ['--upload-pack=x', 'a b', 'ext::sh -c x', 'https://user:tok@host/r.git']) {
      expect(normalizeSource(bad, null)).toMatchObject({ ok: false, code: 'invalid-source' });
    }
    expect(normalizeSource('owner/repo', '--x')).toMatchObject({ ok: false });
  });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

describe('PluginService', () => {
  let tmp: string;
  let repo: string;
  let service: PluginService;

  function makeRepo(name: string, files: Record<string, unknown>): string {
    const dir = path.join(tmp, name);
    mkdirSync(dir);
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.email', 't@t.t');
    git(dir, 'config', 'user.name', 't');
    git(dir, 'config', 'commit.gpgsign', 'false');
    for (const [file, content] of Object.entries(files)) {
      writeFileSync(path.join(dir, file), JSON.stringify(content));
    }
    git(dir, 'add', '.');
    git(dir, 'commit', '-q', '-m', 'init');
    return dir;
  }

  beforeEach(() => {
    tmp = mkdtempSync(path.join(tmpdir(), 'luna-plugins-'));
    repo = makeRepo('src', { 'plugin.json': manifest });
    service = new PluginService(path.join(tmp, 'data'), '0.1.0');
  });
  afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  async function install(source = repo) {
    const prepared = await service.prepare(source, null, 'op');
    if (!prepared.ok) throw new Error(prepared.message);
    expect(await service.confirm(prepared.preview.stagingId)).toEqual({ ok: true });
    return prepared.preview;
  }

  it('lists nothing at first', async () => {
    expect(await service.list()).toEqual({ ok: true, plugins: [] });
  });

  it('shows the commit in the trust step and installs it enabled only after confirm', async () => {
    const prepared = await service.prepare(repo, null, 'op');
    if (!prepared.ok) throw new Error(prepared.message);
    expect(prepared.preview.commit).toBe(git(repo, 'rev-parse', 'HEAD').slice(0, 12));
    expect(prepared.preview.id).toBe('branch-badge');
    expect(await service.list()).toEqual({ ok: true, plugins: [] });

    await service.confirm(prepared.preview.stagingId);
    const listed = await service.list();
    if (!listed.ok) throw new Error('list failed');
    expect(listed.plugins).toHaveLength(1);
    expect(listed.plugins[0]).toMatchObject({ id: 'branch-badge', state: 'enabled' });
    expect(existsSync(path.join(tmp, 'data', 'plugins', 'branch-badge', '.git'))).toBe(false);
  });

  it('discards a declined install', async () => {
    const prepared = await service.prepare(repo, null, 'op');
    if (!prepared.ok) throw new Error(prepared.message);
    await service.cancel({ stagingId: prepared.preview.stagingId });
    expect(await service.confirm(prepared.preview.stagingId)).toMatchObject({
      ok: false,
      code: 'not-found',
    });
  });

  it('reports a missing repository, a missing manifest and a duplicate', async () => {
    expect(await service.prepare(path.join(tmp, 'nope'), null, 'a')).toMatchObject({
      ok: false,
      code: 'clone-failed',
    });
    const bare = makeRepo('bare', { 'readme.json': {} });
    expect(await service.prepare(bare, null, 'b')).toMatchObject({
      ok: false,
      code: 'invalid-manifest',
    });
    await install();
    expect(await service.prepare(repo, null, 'c')).toMatchObject({
      ok: false,
      code: 'already-installed',
    });
  });

  it('refuses an API newer than Luna offers', async () => {
    const newer = makeRepo('newer', { 'plugin.json': { ...manifest, id: 'newer', apiVersion: 2 } });
    expect(await service.prepare(newer, null, 'op')).toMatchObject({
      ok: false,
      code: 'api-too-new',
    });
  });

  it('installs a plugin that needs a newer Luna as off and refuses to enable it', async () => {
    const future = makeRepo('future', {
      'plugin.json': { ...manifest, id: 'future', minLunaVersion: '9.0.0' },
    });
    await install(future);
    const listed = await service.list();
    if (!listed.ok) throw new Error('list failed');
    expect(listed.plugins[0]?.state).toBe('needs-newer-luna');
    expect(await service.setEnabled('future', true)).toMatchObject({
      ok: false,
      code: 'needs-newer-luna',
    });
  });

  it('pins a ref', async () => {
    const first = git(repo, 'rev-parse', 'HEAD');
    writeFileSync(
      path.join(repo, 'plugin.json'),
      JSON.stringify({ ...manifest, version: '0.4.0' }),
    );
    git(repo, 'commit', '-qam', 'bump');
    const prepared = await service.prepare(repo, first, 'op');
    if (!prepared.ok) throw new Error(prepared.message);
    expect(prepared.preview.version).toBe('0.3.0');
    expect(prepared.preview.commit).toBe(first.slice(0, 12));
  });

  it('checks a repository for a newer commit with ls-remote', async () => {
    await install();
    const status = async () => {
      const r = await service.checkUpdates();
      return r.ok ? r.statuses['branch-badge'] : null;
    };
    expect(await status()).toBe('current');
    writeFileSync(
      path.join(repo, 'plugin.json'),
      JSON.stringify({ ...manifest, version: '0.9.0' }),
    );
    git(repo, 'commit', '-qam', 'bump');
    expect(await status()).toBe('available');
  });

  it('toggles, and keeps the choice', async () => {
    await install();
    expect(await service.setEnabled('branch-badge', false)).toEqual({ ok: true });
    const listed = await service.list();
    if (!listed.ok) throw new Error('list failed');
    expect(listed.plugins[0]?.state).toBe('disabled');
    expect(await service.setEnabled('nope', true)).toMatchObject({ ok: false, code: 'not-found' });
  });

  it('updates to the new commit and leaves the old one when the update fails', async () => {
    await install();
    writeFileSync(
      path.join(repo, 'plugin.json'),
      JSON.stringify({ ...manifest, version: '0.4.0' }),
    );
    git(repo, 'commit', '-qam', 'bump');
    expect(await service.update('branch-badge')).toEqual({ ok: true });
    let listed = await service.list();
    if (!listed.ok) throw new Error('list failed');
    expect(listed.plugins[0]).toMatchObject({
      version: '0.4.0',
      commit: git(repo, 'rev-parse', 'HEAD').slice(0, 12),
    });

    rmSync(repo, { recursive: true, force: true });
    expect(await service.update('branch-badge')).toMatchObject({
      ok: false,
      code: 'update-failed',
    });
    listed = await service.list();
    if (!listed.ok) throw new Error('list failed');
    expect(listed.plugins[0]?.version).toBe('0.4.0');
  });

  it('uninstalls and keeps the data folder unless asked to delete it', async () => {
    await install();
    const data = path.join(tmp, 'data', 'plugin-data', 'branch-badge');
    mkdirSync(data, { recursive: true });
    expect(await service.uninstall('branch-badge', false)).toEqual({ ok: true });
    expect(existsSync(data)).toBe(true);
    expect(await service.list()).toEqual({ ok: true, plugins: [] });
    await install();
    expect(await service.uninstall('branch-badge', true)).toEqual({ ok: true });
    expect(existsSync(data)).toBe(false);
  });

  it('detects a plugin folder written into the plugins directory and installs it in place', async () => {
    const draft = path.join(tmp, 'data', 'plugins', 'branch-badge');
    mkdirSync(draft, { recursive: true });
    writeFileSync(path.join(draft, 'plugin.json'), JSON.stringify(manifest));
    mkdirSync(path.join(tmp, 'data', 'plugins', 'not-a-plugin'), { recursive: true });

    const found = await service.drafts();
    expect(found.drafts).toEqual([
      { id: 'branch-badge', name: 'Branch badge', version: '0.3.0', path: draft },
    ]);

    const prepared = await service.prepare(draft, null, 'op-draft');
    if (!prepared.ok) throw new Error('prepare failed');
    expect(await service.confirm(prepared.preview.stagingId)).toEqual({ ok: true });
    expect((await service.drafts()).drafts).toEqual([]);
    const listed = await service.list();
    if (!listed.ok) throw new Error('list failed');
    expect(listed.plugins.map((p) => p.id)).toEqual(['branch-badge']);
  });
});
