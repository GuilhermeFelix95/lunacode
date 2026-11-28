import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PluginInfo, PluginPanelPost } from '@luna/shared';
import { PluginRuntime, type PluginProcess } from './plugin-runtime.service';
import type { PluginLaunch, PluginService } from './plugin.service';

class FakeProcess implements PluginProcess {
  sent: Record<string, unknown>[] = [];
  killed = false;
  private messageListener: (m: unknown) => void = () => undefined;
  private exitListener: () => void = () => undefined;
  postMessage(m: unknown): void {
    this.sent.push(m as Record<string, unknown>);
  }
  onMessage(l: (m: unknown) => void): void {
    this.messageListener = l;
  }
  onExit(l: () => void): void {
    this.exitListener = l;
  }
  kill(): void {
    this.killed = true;
    this.exitListener();
  }
  fromPlugin(m: unknown): void {
    this.messageListener(m);
  }
  crash(): void {
    this.exitListener();
  }
}

const launch = (id: string): PluginLaunch => ({
  id,
  entry: `/p/${id}/index.js`,
  cwd: `/p/${id}`,
  dataDir: `/d/${id}`,
});

const info = (id: string, state: PluginInfo['state'] = 'enabled'): PluginInfo => ({
  id,
  name: id,
  categories: [],
  version: '1.0.0',
  description: null,
  repo: 'r',
  ref: null,
  commit: 'c',
  state,
  minLunaVersion: '0.0.0',
});

function setup(launches: PluginLaunch[]) {
  const procs: FakeProcess[] = [];
  const plugins = {
    launches: vi.fn(async () => launches),
    launchOf: vi.fn(async (id: string) => launches.find((l) => l.id === id) ?? null),
    list: vi.fn(async () => ({ ok: true as const, plugins: launches.map((l) => info(l.id)) })),
    confirm: vi.fn(async () => ({ ok: true as const })),
    setEnabled: vi.fn(async () => ({ ok: true as const })),
    update: vi.fn(async () => ({ ok: true as const })),
    uninstall: vi.fn(async () => ({ ok: true as const })),
    contributions: vi.fn(async () => ({
      themes: [],
      panels: launches.map((l) => ({
        pluginId: l.id,
        id: 'main',
        title: 'Main',
        url: 'luna-plugin://' + l.id + '/p.html',
      })),
      commands: launches.map((l) => ({ pluginId: l.id, id: 'hi', title: 'Hi', keybinding: null })),
    })),
  };
  const onChange = vi.fn();
  const posts: PluginPanelPost[] = [];
  const runtime = new PluginRuntime(
    plugins as unknown as PluginService,
    () => {
      const p = new FakeProcess();
      procs.push(p);
      return p;
    },
    '1.2.3',
    onChange,
    (post) => posts.push(post),
  );
  return { runtime, procs, plugins, onChange, posts };
}

const set = (id: string, text: string, extra: object = {}) => ({
  jsonrpc: '2.0',
  id: 1,
  method: 'statusBar.set',
  params: { id, text, ...extra },
});

describe('PluginRuntime', () => {
  it('starts enabled plugins and sends luna.init', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    expect(procs).toHaveLength(1);
    expect(procs[0]?.sent[0]).toMatchObject({
      method: 'luna.init',
      params: {
        apiVersion: 1,
        lunaVersion: '1.2.3',
        dataDir: '/d/a',
        project: { folder: null, branch: null },
      },
    });
  });

  it('tells running plugins about the project, once per change', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    runtime.setProject('/work/app', 'main');
    runtime.setProject('/work/app', 'main');
    runtime.setProject('/work/app', 'dev');
    runtime.setProject(null, 'ignored');
    const sent = procs[0]?.sent.filter((m) => (m as { method: string }).method === 'luna.project');
    expect(sent?.map((m) => (m as { params: unknown }).params)).toEqual([
      { folder: '/work/app', branch: 'main' },
      { folder: '/work/app', branch: 'dev' },
      { folder: null, branch: null },
    ]);
  });

  it('sends the current project in luna.init to a plugin that starts later', async () => {
    const { runtime, procs } = setup([launch('a')]);
    runtime.setProject('/work/app', 'main');
    await runtime.startAll();
    expect(procs[0]?.sent[0]).toMatchObject({
      params: { project: { folder: '/work/app', branch: 'main' } },
    });
  });

  it('keeps status items and answers the request', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    procs[0]?.fromPlugin(set('x', 'Hi', { tooltip: 'tip', clickable: true }));
    expect(runtime.statusItems()).toEqual([
      { pluginId: 'a', id: 'x', text: 'Hi', tooltip: 'tip', clickable: true, icon: null },
    ]);
    expect(procs[0]?.sent.at(-1)).toEqual({ jsonrpc: '2.0', id: 1, result: null });
    procs[0]?.fromPlugin({ jsonrpc: '2.0', method: 'statusBar.remove', params: { id: 'x' } });
    expect(runtime.statusItems()).toEqual([]);
  });

  it('rejects bad params, unknown methods and non-JSON-RPC messages', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    procs[0]?.fromPlugin(set('x', ''));
    expect(procs[0]?.sent.at(-1)).toMatchObject({ error: { code: -32602 } });
    procs[0]?.fromPlugin({ jsonrpc: '2.0', id: 2, method: 'fs.read', params: {} });
    expect(procs[0]?.sent.at(-1)).toMatchObject({ id: 2, error: { code: -32601 } });
    procs[0]?.fromPlugin('hello');
    expect(procs[0]?.sent.at(-1)).toMatchObject({ id: null, error: { code: -32600 } });
    expect(runtime.statusItems()).toEqual([]);
  });

  it('accepts only icons from the fixed list', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    procs[0]?.fromPlugin(set('x', 'ok', { icon: 'rocket' }));
    expect(runtime.statusItems()[0]?.icon).toBe('rocket');
    procs[0]?.fromPlugin(set('y', 'bad', { icon: 'https://x/i.svg' }));
    expect(procs[0]?.sent.at(-1)).toMatchObject({ error: { code: -32602 } });
    expect(runtime.statusItems()).toHaveLength(1);
  });

  it('limits the number of items per plugin', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    for (let i = 0; i < 9; i++) procs[0]?.fromPlugin(set(`i${i}`, 't'));
    expect(runtime.statusItems()).toHaveLength(8);
  });

  it('forwards a click only for clickable items', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    procs[0]?.fromPlugin(set('plain', 'p'));
    procs[0]?.fromPlugin(set('btn', 'b', { clickable: true }));
    const before = procs[0]?.sent.length ?? 0;
    runtime.statusClick('a', 'plain');
    expect(procs[0]?.sent).toHaveLength(before);
    runtime.statusClick('a', 'btn');
    expect(procs[0]?.sent.at(-1)).toMatchObject({
      method: 'statusBar.click',
      params: { id: 'btn' },
    });
  });

  it('marks only the crashed plugin as failed and drops its items', async () => {
    const { runtime, procs, onChange } = setup([launch('a'), launch('b')]);
    await runtime.startAll();
    procs[0]?.fromPlugin(set('x', 'A'));
    procs[1]?.fromPlugin(set('y', 'B'));
    procs[0]?.crash();
    const result = await runtime.list();
    const states = result.ok ? Object.fromEntries(result.plugins.map((p) => [p.id, p.state])) : {};
    expect(states).toEqual({ a: 'failed', b: 'enabled' });
    expect(runtime.statusItems().map((i) => i.pluginId)).toEqual(['b']);
    expect(onChange).toHaveBeenCalled();
  });

  it('does not treat a deliberate stop as a failure, and restarts on re-enable', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    await runtime.setEnabled('a', false);
    expect(procs[0]?.killed).toBe(true);
    const result = await runtime.list();
    expect(result.ok && result.plugins[0]?.state).toBe('enabled');
    expect(procs).toHaveLength(2);
  });

  it('starts a newly installed plugin once, without touching running ones', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    await runtime.confirm('staging');
    expect(procs).toHaveLength(1);
  });

  it('stops the process before uninstalling', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    procs[0]?.fromPlugin(set('x', 'A'));
    await runtime.uninstall('a', false);
    expect(procs[0]?.killed).toBe(true);
    expect(runtime.statusItems()).toEqual([]);
  });

  it('runs only declared commands of running plugins', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    const before = procs[0]?.sent.length ?? 0;
    await runtime.runCommand('a', 'unknown');
    await runtime.runCommand('zzz', 'hi');
    expect(procs[0]?.sent).toHaveLength(before);
    await runtime.runCommand('a', 'hi');
    expect(procs[0]?.sent.at(-1)).toMatchObject({ method: 'command.run', params: { id: 'hi' } });
  });

  it('lists commands only for plugins whose code is running', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    expect((await runtime.contributions()).commands).toHaveLength(1);
    procs[0]?.crash();
    expect((await runtime.contributions()).commands).toHaveLength(0);
  });

  it('relays panel messages only for a declared panel of a running plugin', async () => {
    const { runtime, procs } = setup([launch('a')]);
    await runtime.startAll();
    await runtime.panelMessage('a', 'main', { n: 1 });
    await runtime.panelMessage('a', 'other', { n: 2 });
    await runtime.panelMessage('ghost', 'main', { n: 3 });
    await runtime.panelMessage('a', 'main', 'x'.repeat(70 * 1024));
    const got = procs[0]?.sent.filter((m) => m['method'] === 'panel.message');
    expect(got).toEqual([
      { jsonrpc: '2.0', method: 'panel.message', params: { panelId: 'main', data: { n: 1 } } },
    ]);
  });

  it('forwards panel.post from the plugin and rejects bad or oversized ones', async () => {
    const { runtime, procs, posts, onChange } = setup([launch('a')]);
    await runtime.startAll();
    onChange.mockClear();
    const post = (params: object) =>
      procs[0]?.fromPlugin({ jsonrpc: '2.0', id: 7, method: 'panel.post', params });
    post({ panelId: 'main', data: { ok: true } });
    post({ panelId: 'main', data: 'x'.repeat(70 * 1024) });
    post({ data: 1 });
    expect(posts).toEqual([{ pluginId: 'a', panelId: 'main', data: { ok: true } }]);
    expect(onChange).not.toHaveBeenCalled();
    const errors = procs[0]?.sent.filter((m) => 'error' in m);
    expect(errors).toHaveLength(2);
  });

  it('marks the plugin failed when the process cannot be spawned', async () => {
    const plugins = {
      launches: async () => [launch('a')],
      list: async () => ({ ok: true as const, plugins: [info('a')] }),
    };
    const runtime = new PluginRuntime(
      plugins as unknown as PluginService,
      () => {
        throw new Error('no');
      },
      '1.0.0',
      () => undefined,
    );
    await runtime.startAll();
    const result = await runtime.list();
    expect(result.ok && result.plugins[0]?.state).toBe('failed');
  });
});

describe('PluginService.launchOf', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'luna-launch-'));
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it('returns launch info only for an enabled plugin that has code', async () => {
    const { PluginService: Real } = await import('./plugin.service');
    const service = new Real(root, '1.0.0');
    const write = async (id: string, manifest: object, enabled: boolean) => {
      await mkdir(join(root, 'plugins', id), { recursive: true });
      await writeFile(join(root, 'plugins', id, 'plugin.json'), JSON.stringify(manifest));
      return [id, { repo: 'r', ref: null, commit: 'abc', enabled }] as const;
    };
    const base = { version: '1.0.0', apiVersion: 1, minLunaVersion: '1.0.0' };
    const entries = [
      await write('code', { ...base, id: 'code', name: 'c', main: 'index.js' }, true),
      await write('theme', { ...base, id: 'theme', name: 't' }, true),
      await write('off', { ...base, id: 'off', name: 'o', main: 'index.js' }, false),
      await write(
        'new',
        { ...base, id: 'new', name: 'n', main: 'i.js', minLunaVersion: '9.0.0' },
        true,
      ),
    ];
    await writeFile(
      join(root, 'plugins.json'),
      JSON.stringify({ version: 1, plugins: Object.fromEntries(entries) }),
    );
    expect(await service.launchOf('code')).toEqual({
      id: 'code',
      entry: join(root, 'plugins', 'code', 'index.js'),
      cwd: join(root, 'plugins', 'code'),
      dataDir: join(root, 'plugin-data', 'code'),
    });
    expect(await service.launchOf('theme')).toBeNull();
    expect(await service.launchOf('off')).toBeNull();
    expect(await service.launchOf('new')).toBeNull();
    expect((await service.launches()).map((l) => l.id)).toEqual(['code']);
  });
});
