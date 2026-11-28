import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { copyPluginFolder, isLocalFolder, isPlainFolder } from './plugin-folder';
import { PluginService } from './plugin.service';

let base: string;
beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'luna-folder-'));
});
afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

const manifest = (id = 'demo') =>
  JSON.stringify({ id, name: 'Demo', version: '1.0.0', apiVersion: 1, minLunaVersion: '0.0.0' });

async function makePlugin(name = 'src', id = 'demo'): Promise<string> {
  const dir = join(base, name);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'plugin.json'), manifest(id));
  return dir;
}

describe('isLocalFolder', () => {
  it('accepts an existing absolute folder only', async () => {
    const dir = await makePlugin();
    expect(await isLocalFolder(dir)).toBe(true);
    expect(await isLocalFolder(join(dir, 'plugin.json'))).toBe(false);
    expect(await isLocalFolder(join(base, 'missing'))).toBe(false);
    expect(await isLocalFolder('owner/repo')).toBe(false);
  });
});

describe('isPlainFolder', () => {
  it('is false for a folder that holds a .git', async () => {
    const dir = await makePlugin();
    expect(await isPlainFolder(dir)).toBe(true);
    await mkdir(join(dir, '.git'));
    expect(await isPlainFolder(dir)).toBe(false);
  });
});

describe('copyPluginFolder', () => {
  it('copies files, skips .git and node_modules, and changes the fingerprint with content', async () => {
    const src = await makePlugin();
    await mkdir(join(src, '.git'));
    await writeFile(join(src, '.git', 'HEAD'), 'x');
    await mkdir(join(src, 'node_modules'));
    await writeFile(join(src, 'node_modules', 'a.js'), 'x');
    await mkdir(join(src, 'sub'));
    await writeFile(join(src, 'sub', 'a.css'), 'body{}');
    const dest = join(base, 'dest');
    const first = await copyPluginFolder(src, dest);
    expect(first.ok).toBe(true);
    expect(await readFile(join(dest, 'sub', 'a.css'), 'utf8')).toBe('body{}');
    await expect(readFile(join(dest, '.git', 'HEAD'))).rejects.toThrow();
    await expect(readFile(join(dest, 'node_modules', 'a.js'))).rejects.toThrow();
    await writeFile(join(src, 'sub', 'a.css'), 'body{color:red}');
    const second = await copyPluginFolder(src, join(base, 'dest2'));
    expect(second.ok && first.ok && second.fingerprint !== first.fingerprint).toBe(true);
  });

  it('skips symbolic links', async () => {
    const src = await makePlugin();
    const outside = join(base, 'secret.txt');
    await writeFile(outside, 'secret');
    try {
      await symlink(outside, join(src, 'link.txt'));
    } catch {
      return; // symlinks need privileges on some Windows setups
    }
    const dest = join(base, 'dest');
    await copyPluginFolder(src, dest);
    await expect(readFile(join(dest, 'link.txt'))).rejects.toThrow();
  });
});

describe('PluginService with a local folder', () => {
  const service = () => new PluginService(join(base, 'root'), '1.0.0');

  it('prepares, installs and updates from a folder that is not a git repository', async () => {
    const src = await makePlugin();
    const svc = service();
    const prepared = await svc.prepare(src, null, 'op1');
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(prepared.preview.repo).toBe(src);
    expect(await svc.confirm(prepared.preview.stagingId)).toEqual({ ok: true });

    const listed = await svc.list();
    expect(listed.ok && listed.plugins[0]?.repo).toBe(src);

    await writeFile(join(src, 'plugin.json'), manifest().replace('1.0.0', '1.1.0'));
    expect(await svc.update('demo')).toEqual({ ok: true });
    const after = await svc.list();
    expect(after.ok && after.plugins[0]?.version).toBe('1.1.0');
  });

  it('refuses a folder without a valid plugin.json and one already installed', async () => {
    const empty = join(base, 'empty');
    await mkdir(empty);
    const svc = service();
    const bad = await svc.prepare(empty, null, 'op1');
    expect(bad.ok === false && bad.code).toBe('invalid-manifest');

    const src = await makePlugin();
    const ok = await svc.prepare(src, null, 'op2');
    if (ok.ok) await svc.confirm(ok.preview.stagingId);
    const again = await svc.prepare(src, null, 'op3');
    expect(again.ok === false && again.code).toBe('already-installed');
  });

  it('refuses the folder that holds the plugins directory', async () => {
    await mkdir(join(base, 'root', 'plugins'), { recursive: true });
    const result = await service().prepare(join(base, 'root'), null, 'op1');
    expect(result.ok === false && result.code).toBe('invalid-source');
  });
});

describe('PluginService.checkUpdates', () => {
  it('reports a folder as current, then available after a change, then unknown when gone', async () => {
    const src = await makePlugin();
    const svc = new PluginService(join(base, 'root'), '1.0.0');
    const prepared = await svc.prepare(src, null, 'op1');
    if (prepared.ok) await svc.confirm(prepared.preview.stagingId);
    const status = async () => {
      const r = await svc.checkUpdates();
      return r.ok ? r.statuses['demo'] : null;
    };
    expect(await status()).toBe('current');
    await writeFile(join(src, 'plugin.json'), manifest().replace('1.0.0', '1.2.0'));
    expect(await status()).toBe('available');
    await rm(src, { recursive: true, force: true });
    expect(await status()).toBe('unknown');
  });
});
