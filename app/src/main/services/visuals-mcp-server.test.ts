import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { VisualsMcpServer } from './visuals-mcp-server';
import { VisualsService } from './visuals.service';

let server: VisualsMcpServer | undefined;
afterEach(() => server?.stop());

async function started() {
  const visuals = new VisualsService(await mkdtemp(join(tmpdir(), 'luna-visuals-')));
  server = new VisualsMcpServer(visuals);
  await server.start();
  const [config] = server.configFor('sess-1');
  if (!config) throw new Error('no config');
  return {
    visuals,
    url: config.url,
    headers: { ...config.headers, 'Content-Type': 'application/json' },
  };
}

const rpc = (id: number, method: string, params?: unknown) =>
  JSON.stringify({ jsonrpc: '2.0', id, method, params });

describe('VisualsMcpServer', () => {
  it('offers nothing until it is listening', () => {
    expect(new VisualsMcpServer({} as VisualsService).configFor('s')).toEqual([]);
  });

  it('shows a visual for the session in the URL and serves it with a CSP', async () => {
    const { visuals, url, headers } = await started();
    const body = rpc(1, 'tools/call', {
      name: 'show_visual',
      arguments: { title: 'Login', html: '<h1>Hi</h1>' },
    });
    const res = await fetch(url, { method: 'POST', headers, body });
    const reply = (await res.json()) as { result: { isError?: boolean } };
    expect(reply.result.isError).not.toBe(true);
    const [visual] = await visuals.list('sess-1');
    if (!visual) throw new Error('no visual');
    const view = server?.viewUrl('sess-1', visual.id);
    const page = await fetch(view ?? '');
    expect(await page.text()).toBe('<h1>Hi</h1>');
    expect(page.headers.get('content-security-policy')).toContain("connect-src 'none'");
    const wrong = (view ?? '').replace('/view/', '/view/0');
    expect((await fetch(wrong)).status).toBe(404);
  });

  it('refuses a missing token and requests with an Origin', async () => {
    const { url, headers } = await started();
    expect((await fetch(url, { method: 'POST', body: rpc(1, 'ping') })).status).toBe(401);
    const withOrigin = await fetch(url, {
      method: 'POST',
      headers: { ...headers, Origin: 'http://evil.test' },
      body: rpc(1, 'ping'),
    });
    expect(withOrigin.status).toBe(401);
  });

  it('answers a bad call with an error result', async () => {
    const { url, headers } = await started();
    const body = rpc(1, 'tools/call', { name: 'show_visual', arguments: { title: 'x' } });
    const reply = (await (await fetch(url, { method: 'POST', headers, body })).json()) as {
      result: { isError: boolean };
    };
    expect(reply.result.isError).toBe(true);
  });
});
