import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ControlledPage } from './browser-control.service';
import { BrowserMcpServer } from './browser-mcp-server';

const page = (): ControlledPage => ({
  load: vi.fn(),
  navigate: vi.fn(),
  state: () => ({
    url: 'http://localhost/',
    title: 'T',
    canGoBack: false,
    canGoForward: false,
    loading: false,
    failed: false,
  }),
  cdp: vi.fn(async () => ({ nodes: [] })),
  screenshot: vi.fn(async () => 'PNG'),
  takeDialogs: vi.fn((): string[] => []),
  setDialogAnswer: vi.fn(),
});

let server: BrowserMcpServer | undefined;
afterEach(() => server?.stop());

async function started(): Promise<{ url: string; headers: Record<string, string> }> {
  server = new BrowserMcpServer(page);
  await server.start();
  const [config] = server.configFor('/proj');
  if (!config) throw new Error('no config');
  return { url: config.url, headers: { ...config.headers, 'Content-Type': 'application/json' } };
}

const call = (id: number, method: string) => JSON.stringify({ jsonrpc: '2.0', id, method });

describe('BrowserMcpServer', () => {
  it('offers nothing until it is listening', () => {
    expect(new BrowserMcpServer(page).configFor('/p')).toEqual([]);
  });

  it('serves tools to a client that sends its token', async () => {
    const { url, headers } = await started();
    const res = await fetch(url, { method: 'POST', headers, body: call(1, 'tools/list') });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { result: { tools: unknown[] } };
    expect(body.result.tools.length).toBeGreaterThan(0);
  });

  it('refuses a missing or wrong token', async () => {
    const { url } = await started();
    const none = await fetch(url, { method: 'POST', body: call(1, 'ping') });
    const wrong = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer nope' },
      body: call(1, 'ping'),
    });
    expect(none.status).toBe(401);
    expect(wrong.status).toBe(401);
  });

  it('refuses requests that carry an Origin, as a web page would', async () => {
    const { url, headers } = await started();
    const res = await fetch(url, {
      method: 'POST',
      headers: { ...headers, Origin: 'http://evil.test' },
      body: call(1, 'ping'),
    });
    expect(res.status).toBe(401);
  });

  it('keeps offering the endpoint but fails tool calls while switched off', async () => {
    const { url, headers } = await started();
    server?.setEnabled(false);
    expect(server?.configFor('/proj')).toHaveLength(1);
    const body = JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'browser_snapshot', arguments: {} },
    });
    const res = await fetch(url, { method: 'POST', headers, body });
    expect(res.status).toBe(200);
    const reply = (await res.json()) as { result: { isError: boolean } };
    expect(reply.result.isError).toBe(true);
    server?.setEnabled(true);
    const again = await fetch(url, { method: 'POST', headers, body });
    const ok = (await again.json()) as { result: { isError?: boolean } };
    expect(ok.result.isError).not.toBe(true);
  });

  it('answers 202 to notifications and 405 to GET', async () => {
    const { url, headers } = await started();
    const note = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    });
    expect(note.status).toBe(202);
    expect((await fetch(url, { headers })).status).toBe(405);
  });
});
