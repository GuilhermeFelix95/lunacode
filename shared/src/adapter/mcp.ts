import type { McpServerConfig } from './session';

/** The `mcpServers` entries of an ACP `session/new` for HTTP servers. */
export function acpMcpServers(servers: McpServerConfig[] | undefined): unknown[] {
  return (servers ?? []).map((s) => ({
    type: 'http',
    name: s.name,
    url: s.url,
    headers: Object.entries(s.headers).map(([name, value]) => ({ name, value })),
  }));
}
