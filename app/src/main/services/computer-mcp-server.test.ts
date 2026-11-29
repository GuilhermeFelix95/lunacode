import { afterEach, describe, expect, it, vi } from 'vitest';
import { ComputerControl } from './computer-control.service';
import { ComputerMcpServer } from './computer-mcp-server';

let server: ComputerMcpServer | undefined;
afterEach(() => server?.stop());

async function started() {
  const request = vi.fn(async () => []);
  const control = new ComputerControl({ request, stop: vi.fn() }, () => ({
    enabled: true,
    level: 'open',
    noticeSeen: true,
  }));
  server = new ComputerMcpServer(control);
  await server.start();
  const [config] = server.configFor();
  if (!config) throw new Error('no config');
  return {
    url: config.url,
    headers: { ...config.headers, 'Content-Type': 'application/json' },
    request,
  };
}

const rpc = (id: number, method: string, params?: unknown) =>
  JSON.stringify({ jsonrpc: '2.0', id, method, params });

describe('ComputerMcpServer', () => {
  it('offers nothing until it is listening', () => {
    expect(new ComputerMcpServer({} as ComputerControl).configFor()).toEqual([]);
  });

  it('lists the computer tools for a client with the token', async () => {
    const { url, headers } = await started();
    const res = await fetch(url, { method: 'POST', headers, body: rpc(1, 'tools/list') });
    const body = (await res.json()) as { result: { tools: { name: string }[] } };
    expect(body.result.tools.map((t) => t.name)).toEqual(
      expect.arrayContaining(['computer_list_windows', 'computer_get_state', 'computer_click']),
    );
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

  it('runs a tool call through the control', async () => {
    const { url, headers, request } = await started();
    const body = rpc(1, 'tools/call', {
      name: 'computer_click',
      arguments: { hwnd: 3, index: 4 },
    });
    const res = await fetch(url, { method: 'POST', headers, body });
    const reply = (await res.json()) as { result: { isError?: boolean } };
    expect(reply.result.isError).not.toBe(true);
    expect(request).toHaveBeenCalledWith(
      'click',
      expect.objectContaining({ hwnd: 3, index: 4, guard: 'open' }),
    );
  });

  it('answers a bad tool call with an error result instead of crashing', async () => {
    const { url, headers } = await started();
    const body = rpc(1, 'tools/call', { name: 'computer_click', arguments: { index: 4 } });
    const res = await fetch(url, { method: 'POST', headers, body });
    const reply = (await res.json()) as { result: { isError: boolean } };
    expect(reply.result.isError).toBe(true);
  });
});
