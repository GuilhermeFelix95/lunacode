import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

/**
 * Loopback-only static file server for live HTML previews inside EditorPane.
 * Serves files strictly inside registered project roots behind a random per-run token.
 */
export class PreviewServer {
  private server: Server | null = null;
  private port = 0;
  private readonly token = randomBytes(16).toString('hex');
  private readonly roots = new Map<string, string>();

  async start(): Promise<void> {
    const server = createServer((req, res) => void this.handle(req, res));
    await new Promise<void>((resolveReady, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => resolveReady());
    });
    const address = server.address();
    this.port = typeof address === 'object' && address ? address.port : 0;
    this.server = server;
  }

  stop(): void {
    this.server?.close();
    this.server = null;
  }

  urlFor(root: string, relativePath: string): string | null {
    if (!this.server || !this.port) return null;
    const normalizedRoot = resolve(root);
    const rootId = createHash('sha256').update(normalizedRoot).digest('hex').slice(0, 12);
    this.roots.set(rootId, normalizedRoot);
    const cleanRel = relativePath
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .split('/')
      .map(encodeURIComponent)
      .join('/');
    return `http://127.0.0.1:${this.port}/preview/${this.token}/${rootId}/${cleanRel}`;
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const fail = (status: number) => {
      res.writeHead(status);
      res.end();
    };
    const host = req.headers.host ?? '';
    if (
      req.method !== 'GET' ||
      (host !== `127.0.0.1:${this.port}` && host !== `localhost:${this.port}`)
    ) {
      return fail(404);
    }
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length < 4 || parts[0] !== 'preview' || parts[1] !== this.token) return fail(404);

    const rootDir = this.roots.get(parts[2] ?? '');
    if (!rootDir) return fail(404);

    let relPath: string;
    try {
      relPath = parts.slice(3).map(decodeURIComponent).join('/');
    } catch {
      return fail(400);
    }
    const fullPath = resolve(rootDir, relPath);
    if (fullPath !== rootDir && !fullPath.startsWith(rootDir + sep)) return fail(403);

    try {
      const content = await readFile(fullPath);
      const mime = MIME[extname(fullPath).toLowerCase()] ?? 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': mime,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      });
      res.end(content);
    } catch {
      fail(404);
    }
  }
}
