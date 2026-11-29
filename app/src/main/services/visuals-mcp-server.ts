import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { VISUAL_CSP, type McpServerConfig } from '@luna/shared';
import { arg, handleMcp, object, text, type Tool } from './browser-mcp';
import { readBody } from './browser-mcp-server';
import { applyVisualMobile, applyVisualTheme } from './visual-theme';
import type { VisualsService } from './visuals.service';

const NAME = 'luna-app-visuals';

interface Scope {
  sessionId: string;
  visuals: VisualsService;
}

const TOOLS: Tool<Scope>[] = [
  {
    name: 'show_visual',
    description:
      'Show a page in the Luna Visuals panel next to the chat: a UI mockup, prototype, diagram, chart or report the user can look at and try. Pass one complete, self-contained HTML document with inline CSS and JS (no external images; scripts and styles may come from cdnjs, jsdelivr or unpkg, and fonts from Google Fonts; no network calls from the page). Make it work on a phone width as well. To change a page you showed before, call again with its id: it is replaced in place. Otherwise each call adds a new visual.',
    inputSchema: object(
      {
        title: text('Short name of the page, shown in the list'),
        html: text('The full HTML document'),
        id: text('Optional: the id of a visual to replace (letters, digits, - and _)'),
      },
      ['title', 'html'],
    ),
    run: async ({ sessionId, visuals }, args) => {
      const id = typeof args['id'] === 'string' && args['id'] ? args['id'] : undefined;
      const visual = await visuals.show(sessionId, {
        title: arg(args, 'title'),
        html: arg(args, 'html'),
        ...(id !== undefined && { id }),
      });
      return [
        {
          type: 'text',
          text: `Shown in Luna Visuals as "${visual.title}" (id ${visual.id}). To update this page, call show_visual again with id "${visual.id}".`,
        },
      ];
    },
  },
];

/**
 * A local MCP endpoint (loopback only, random port, random token per run) with one tool that
 * shows an HTML page in Luna Visuals. It also serves a visual to the browser panel, under a
 * path that carries a second random token, because the browser panel only opens http(s) pages.
 */
export class VisualsMcpServer {
  private server: Server | null = null;
  private port = 0;
  private readonly token = randomBytes(32).toString('hex');
  private readonly viewToken = randomBytes(16).toString('hex');

  constructor(private readonly visuals: VisualsService) {}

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
  configFor(sessionId: string): McpServerConfig[] {
    if (!this.server) return [];
    return [
      {
        name: NAME,
        url: `http://127.0.0.1:${this.port}/mcp?session=${encodeURIComponent(sessionId)}`,
        headers: { Authorization: `Bearer ${this.token}` },
      },
    ];
  }

  /** An address the browser panel can open to see one visual. */
  viewUrl(sessionId: string, id: string): string | null {
    if (!this.server) return null;
    return `http://127.0.0.1:${this.port}/view/${this.viewToken}/${encodeURIComponent(sessionId)}/${encodeURIComponent(id)}`;
  }

  private hostOk(req: IncomingMessage): boolean {
    const host = req.headers.host ?? '';
    return host === `127.0.0.1:${this.port}` || host === `localhost:${this.port}`;
  }

  private authorized(req: IncomingMessage): boolean {
    if (!this.hostOk(req)) return false;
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
    if (url.pathname.startsWith('/view/')) return this.view(req, res, url);
    if (!this.authorized(req)) return send(401);
    if (url.pathname !== '/mcp') return send(404);
    if (req.method !== 'POST') return send(405);
    const sessionId = url.searchParams.get('session') ?? '';

    let message: unknown;
    try {
      message = JSON.parse(await readBody(req));
    } catch {
      return send(400);
    }
    const scope: Scope = { sessionId, visuals: this.visuals };
    const answer = (m: unknown) => handleMcp(m, () => scope, TOOLS, NAME);
    const reply = Array.isArray(message)
      ? (await Promise.all(message.map(answer))).filter((r) => r !== null)
      : await answer(message);
    if (reply === null || (Array.isArray(reply) && reply.length === 0)) return send(202);
    send(200, reply);
  }

  private async view(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const fail = (status: number): void => {
      res.writeHead(status);
      res.end();
    };
    const [, , token, rawSession, rawId] = url.pathname.split('/');
    if (req.method !== 'GET' || !this.hostOk(req) || token !== this.viewToken) return fail(404);
    let html: string | null;
    try {
      html = await this.visuals.get(
        decodeURIComponent(rawSession ?? ''),
        decodeURIComponent(rawId ?? ''),
      );
    } catch {
      return fail(400);
    }
    if (html === null) return fail(404);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': VISUAL_CSP,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
    // The panel asks for a theme so the page shows in it, whatever the system theme is.
    const theme = url.searchParams.get('theme');
    const device = url.searchParams.get('device') === 'mobile' ? applyVisualMobile(html) : html;
    res.end(theme === 'dark' || theme === 'light' ? applyVisualTheme(device, theme) : device);
  }
}
