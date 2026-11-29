import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { McpServerConfig } from '@luna/shared';
import { handleMcp } from './browser-mcp';
import { readBody } from './browser-mcp-server';
import type { ComputerControl } from './computer-control.service';
import { COMPUTER_TOOLS } from './computer-mcp';

const NAME = 'luna-app-computer';

/**
 * A local MCP endpoint (loopback only, random port, random token per run) that lets a CLI see and
 * drive the desktop. The token only guards this endpoint; it is not a CLI credential.
 */
export class ComputerMcpServer {
  private server: Server | null = null;
  private port = 0;
  private readonly token = randomBytes(32).toString('hex');

  constructor(private readonly control: ComputerControl) {}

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

  /** The entry to hand to a CLI session, or none while the server is down. */
  configFor(): McpServerConfig[] {
    if (!this.server) return [];
    return [
      {
        name: NAME,
        url: `http://127.0.0.1:${this.port}/mcp`,
        headers: { Authorization: `Bearer ${this.token}` },
      },
    ];
  }

  private authorized(req: IncomingMessage): boolean {
    const host = req.headers.host ?? '';
    if (host !== `127.0.0.1:${this.port}` && host !== `localhost:${this.port}`) return false;
    // A browser page cannot call this: CLIs do not send an Origin header.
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
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (!this.authorized(req)) return send(401);
    if (url.pathname !== '/mcp') return send(404);
    if (req.method !== 'POST') return send(405);

    let message: unknown;
    try {
      message = JSON.parse(await readBody(req));
    } catch {
      return send(400);
    }
    const answer = (m: unknown) => handleMcp(m, () => this.control, COMPUTER_TOOLS, NAME);
    const reply = Array.isArray(message)
      ? (await Promise.all(message.map(answer))).filter((r) => r !== null)
      : await answer(message);
    if (reply === null || (Array.isArray(reply) && reply.length === 0)) return send(202);
    send(200, reply);
  }
}
