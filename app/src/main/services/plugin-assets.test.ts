import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolvePluginAsset } from './plugin-assets';

describe('resolvePluginAsset', () => {
  let root: string;
  const active = async (id: string) => id === 'p';

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'luna-assets-'));
    await mkdir(join(root, 'p', 'themes'), { recursive: true });
    await writeFile(join(root, 'p', 'themes', 'a.css'), 'a{}');
    await writeFile(join(root, 'p', 'index.js'), 'x');
    await writeFile(join(root, 'secret.css'), 's{}');
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it('serves a theme file of an active plugin', async () => {
    const r = await resolvePluginAsset(root, 'luna-plugin://p/themes/a.css', active);
    expect(r?.contentType).toBe('text/css');
    expect(r?.file.endsWith('a.css')).toBe(true);
  });

  it('refuses inactive plugins, code files, missing files and other schemes', async () => {
    expect(await resolvePluginAsset(root, 'luna-plugin://q/themes/a.css', active)).toBeNull();
    expect(await resolvePluginAsset(root, 'luna-plugin://p/index.js', active)).toBeNull();
    expect(await resolvePluginAsset(root, 'luna-plugin://p/none.css', active)).toBeNull();
    expect(await resolvePluginAsset(root, 'https://p/themes/a.css', active)).toBeNull();
    expect(await resolvePluginAsset(root, 'not a url', active)).toBeNull();
  });

  it('serves an HTML page only when it is a declared panel', async () => {
    await writeFile(join(root, 'p', 'panel.html'), '<p>hi</p>');
    await writeFile(join(root, 'p', 'other.html'), '<p>no</p>');
    const isPanel = async (id: string, path: string) => id === 'p' && path === 'panel.html';
    const url = 'luna-plugin://p/';
    const ok = await resolvePluginAsset(root, url + 'panel.html', active, isPanel);
    expect(ok).toMatchObject({ contentType: 'text/html', panel: true });
    expect(await resolvePluginAsset(root, url + 'other.html', active, isPanel)).toBeNull();
    expect(await resolvePluginAsset(root, url + 'panel.html', active)).toBeNull();
    const css = await resolvePluginAsset(root, url + 'themes/a.css', active, isPanel);
    expect(css?.panel).toBe(false);
  });

  it('serves a .js file only when declared as a panel file', async () => {
    const isPanel = async (_id: string, path: string) => path === 'index.js';
    const r = await resolvePluginAsset(root, 'luna-plugin://p/index.js', active, isPanel);
    expect(r).toMatchObject({ contentType: 'text/javascript', panel: true });
    expect(await resolvePluginAsset(root, 'luna-plugin://p/index.js', active)).toBeNull();
  });

  it('refuses path traversal', async () => {
    expect(await resolvePluginAsset(root, 'luna-plugin://p/%2e%2e/secret.css', active)).toBeNull();
    expect(
      await resolvePluginAsset(root, 'luna-plugin://p/themes%2f..%2f..%2fsecret.css', active),
    ).toBeNull();
  });

  it('refuses a symlink that leaves the plugin folder', async () => {
    try {
      await symlink(join(root, 'secret.css'), join(root, 'p', 'link.css'));
    } catch {
      return; // symlinks need privileges on some Windows setups
    }
    expect(await resolvePluginAsset(root, 'luna-plugin://p/link.css', active)).toBeNull();
  });
});
