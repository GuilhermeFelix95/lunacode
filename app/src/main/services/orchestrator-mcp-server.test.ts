import { describe, expect, it, vi } from 'vitest';
import type { SessionEnvelope } from '@luna/shared';
import type { AdapterRegistry } from './adapter-registry.service';
import type { GitService } from './git.service';
import { OrchestratorMcpServer } from './orchestrator-mcp-server';
import { OrchestratorService } from './orchestrator.service';
import type { SessionManager } from './session-manager.service';

describe('OrchestratorMcpServer (HTTP MCP integration)', () => {
  it('lists available agents, configures roles, and delegates a task over HTTP JSON-RPC', async () => {
    const listeners = new Set<(e: SessionEnvelope) => void>();
    const sessions = {
      getMeta: vi.fn(() => ({ cliId: 'claude-code', cwd: '/repo', permissionMode: 'default' })),
      onEvent: vi.fn((fn: (e: SessionEnvelope) => void) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      }),
      listModelsFor: vi.fn(async (cliId: string) =>
        cliId === 'codex' ? [{ id: 'gpt-5', label: 'GPT-5' }] : [{ id: 'sonnet', label: 'Sonnet' }],
      ),
      start: vi.fn(async () => ({ localId: 'worker-1' })),
      setModel: vi.fn(async () => undefined),
      close: vi.fn(),
      send: vi.fn((localId: string) => {
        queueMicrotask(() => {
          for (const fn of listeners) {
            fn({ localId, event: { type: 'text_delta', text: 'Reviewed: 0 bugs.' } });
            fn({ localId, event: { type: 'turn_completed', isError: false } });
          }
        });
      }),
    } as unknown as SessionManager;

    const registry = {
      list: vi.fn(async () => [
        {
          id: 'codex',
          displayName: 'Codex',
          detection: { status: 'installed', auth: 'logged-in' },
        },
        {
          id: 'claude-code',
          displayName: 'Claude Code',
          detection: { status: 'installed', auth: 'logged-in' },
        },
      ]),
    } as unknown as AdapterRegistry;

    const git = {} as GitService;
    const service = new OrchestratorService(sessions, git, undefined, undefined, registry);
    const mcp = new OrchestratorMcpServer(service);
    await mcp.start();

    try {
      const [cfg] = mcp.configFor('parent-1');
      expect(cfg).toBeDefined();
      const post = async (method: string, params?: unknown) => {
        const res = await fetch(cfg!.url, {
          method: 'POST',
          headers: { ...cfg!.headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        });
        return (await res.json()) as { result: { content: Array<{ text: string }> } };
      };

      const agentsRes = await post('tools/call', { name: 'list_available_agents', arguments: {} });
      const agentsJson = JSON.parse(agentsRes.result.content[0]!.text) as {
        agents: Array<{ cliId: string }>;
      };
      expect(agentsJson.agents.map((a) => a.cliId)).toEqual(['codex', 'claude-code']);

      await post('tools/call', {
        name: 'configure_roles',
        arguments: {
          roles: [{ id: 'reviewer', name: 'Review', cliId: 'codex', modelId: 'gpt-5' }],
        },
      });

      const delRes = await post('tools/call', {
        name: 'delegate_task',
        arguments: { roleId: 'reviewer', title: 'Check auth', brief: 'Review auth.ts' },
      });
      const delJson = JSON.parse(delRes.result.content[0]!.text) as {
        status: string;
        summary: string;
      };
      expect(delJson.status).toBe('completed');
      expect(delJson.summary).toBe('Reviewed: 0 bugs.');
    } finally {
      mcp.stop();
    }
  });
});
