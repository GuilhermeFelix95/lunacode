import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { McpServerConfig } from '@luna/shared';
import { arg, handleMcp, object, text, type Tool } from './browser-mcp';
import { readBody } from './browser-mcp-server';
import type { OrchestratorService } from './orchestrator.service';

const NAME = 'luna-orchestrator';

interface Scope {
  sessionId: string;
  orchestrator: OrchestratorService;
}

const TOOLS: Tool<Scope>[] = [
  {
    name: 'list_roles',
    description:
      'List the specialist roles configured for this orchestrator session (id, name, cliId, modelId, instructions). Call this before delegating so you pick the right roleId.',
    inputSchema: object({}, []),
    run: async ({ sessionId, orchestrator }) => {
      const config = orchestrator.getConfig(sessionId);
      return [
        {
          type: 'text',
          text: JSON.stringify(
            {
              enabled: config.enabled,
              roles: config.roles,
            },
            null,
            2,
          ),
        },
      ];
    },
  },
  {
    name: 'delegate_task',
    description:
      'Delegate a focused subtask to one of the configured specialist roles (e.g. planner, executor, reviewer, frontend, backend). The worker runs in the project workspace (or an isolated git worktree when worktree=true) and returns a structured result.',
    inputSchema: object(
      {
        roleId: text('The role id from list_roles'),
        title: text('Short 3-8 word title for the subtask'),
        brief: text('Focused, self-contained instructions and context for the worker'),
        files: text('Optional: relevant file paths or symbols'),
        acceptance: text('Optional: observable acceptance criteria or verification steps'),
        worktree: {
          type: 'boolean',
          description:
            'Optional: set true to run this worker in an isolated git worktree for parallel tasks. Leave false for sequential work in the current folder.',
        },
      },
      ['roleId', 'title', 'brief'],
    ),
    run: async ({ sessionId, orchestrator }, args) => {
      const files = typeof args['files'] === 'string' && args['files'] ? args['files'] : undefined;
      const acceptance =
        typeof args['acceptance'] === 'string' && args['acceptance']
          ? args['acceptance']
          : undefined;
      const worktree = args['worktree'] === true;
      const result = await orchestrator.delegateTask(sessionId, {
        roleId: arg(args, 'roleId'),
        title: arg(args, 'title'),
        brief: arg(args, 'brief'),
        ...(files !== undefined && { files }),
        ...(acceptance !== undefined && { acceptance }),
        ...(worktree && { worktree }),
      });
      return [
        {
          type: 'text',
          text: JSON.stringify(
            {
              taskId: result.id,
              role: result.roleName,
              cli: result.cliId,
              model: result.modelId ?? 'default',
              status: result.status,
              ...(result.worktreePath !== undefined && { worktreePath: result.worktreePath }),
              ...(result.summary !== undefined && { summary: result.summary }),
              ...(result.error !== undefined && { error: result.error }),
            },
            null,
            2,
          ),
        },
      ];
    },
  },
];

/**
 * Local loopback MCP server that lets a Maestro CLI session inspect configured roles and
 * delegate subtasks to specialist CLIs/models. Not exposed to worker sessions.
 */
export class OrchestratorMcpServer {
  private server: Server | null = null;
  private port = 0;
  private readonly token = randomBytes(32).toString('hex');

  constructor(private readonly orchestrator: OrchestratorService) {}

  async start(): Promise<void> {
    const server = createServer((req, res) => void this.handle(req, res));
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address();
    this.port = typeof address === 'object' && address ? address.port : 0;
    this.server = server;
  }

  stop(): void {
    this.server?.close();
    this.server = null;
  }

  configFor(sessionId: string): McpServerConfig[] {
    if (!this.server || this.orchestrator.isWorker(sessionId)) return [];
    return [
      {
        name: NAME,
        url: `http://127.0.0.1:${this.port}/mcp?session=${encodeURIComponent(sessionId)}`,
        headers: { Authorization: `Bearer ${this.token}` },
      },
    ];
  }

  private authorized(req: IncomingMessage): boolean {
    const host = req.headers.host ?? '';
    if (host !== `127.0.0.1:${this.port}` && host !== `localhost:${this.port}`) return false;
    if (req.headers.origin !== undefined) return false;
    const given = Buffer.from(req.headers.authorization ?? '');
    const wanted = Buffer.from(`Bearer ${this.token}`);
    return given.length === wanted.length && timingSafeEqual(given, wanted);
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const send = (status: number, body?: unknown): void => {
      res.writeHead(status, body === undefined ? {} : { 'Content-Type': 'application/json' });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    if (!this.authorized(req)) return send(401);
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== '/mcp') return send(404);
    if (req.method !== 'POST') return send(405);
    const sessionId = url.searchParams.get('session') ?? '';

    let message: unknown;
    try {
      message = JSON.parse(await readBody(req));
    } catch {
      return send(400);
    }
    const scope: Scope = { sessionId, orchestrator: this.orchestrator };
    const answer = (m: unknown) => handleMcp(m, () => scope, TOOLS, NAME);
    const reply = Array.isArray(message)
      ? (await Promise.all(message.map(answer))).filter((r) => r !== null)
      : await answer(message);
    if (reply === null || (Array.isArray(reply) && reply.length === 0)) return send(202);
    send(200, reply);
  }
}
