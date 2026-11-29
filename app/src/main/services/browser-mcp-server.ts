import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { McpServerConfig } from '@luna/shared';
import { BrowserControl, type ControlledPage } from './browser-control.service';
import type { BrowserTabs } from './browser.service';
import { handleMcp } from './browser-mcp';

const MAX_BODY = 1_000_000;
const NAME = 'luna-app-browser';
const OFF_MESSAGE =
  'The user turned off agent control of the Luna browser panel. Ask them to turn it back on.';

/**
 * A local MCP endpoint (loopback only, random port, random token per run) that lets a CLI
 * drive the project's browser panel. The token only guards this endpoint; it is not a CLI credential.
 */
export class BrowserMcpServer {
  private server: Server | null = null;
  private port = 0;
  private enabled = true;
  private readonly token = randomBytes(32).toString('hex');
  private readonly controls = new Map<string, { page: ControlledPage; control: BrowserControl }>();

  constructor(
    private readonly pageFor: (cwd: string) => ControlledPage,
    private readonly tabsFor?: (cwd: string) => BrowserTabs,
  ) {}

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

  /** While off, tool calls answer with an error, so the switch applies to running sessions too. */
  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  stop(): void {
    this.server?.close();
    this.server = null;
  }

  /** The entry to hand to a CLI session for this project, or none while the server is down. */
  configFor(cwd: string): McpServerConfig[] {
    if (!this.server) return [];
    return [
      {
        name: NAME,
        url: `http://127.0.0.1:${this.port}/mcp?cwd=${encodeURIComponent(cwd)}`,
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

  private control(cwd: string): BrowserControl {
    const page = this.pageFor(cwd);
    const known = this.controls.get(cwd);
    if (known?.page === page) return known.control;
    const control = new BrowserControl(page, undefined, this.tabsFor?.(cwd), cwd);
    this.controls.set(cwd, { page, control });
    return control;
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
    const cwd = url.searchParams.get('cwd');
    if (!cwd) return send(400);

    const control = (): BrowserControl => {
      if (!this.enabled) throw new Error(OFF_MESSAGE);
      return this.control(cwd);
    };

    let message: unknown;
    try {
      message = JSON.parse(await readBody(req));
    } catch {
      return send(400);
    }
    const reply = Array.isArray(message)
      ? (await Promise.all(message.map((m) => handleMcp(m, control)))).filter((r) => r !== null)
      : await handleMcp(message, control);
    if (reply === null || (Array.isArray(reply) && reply.length === 0)) return send(202);
    send(200, reply);
  }
}

export function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
