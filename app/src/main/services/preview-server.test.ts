import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PreviewServer } from './preview-server';

describe('PreviewServer', () => {
  it('serves local HTML and sibling CSS and blocks path traversal', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'luna-preview-'));
    await writeFile(
      join(dir, 'index.html'),
      '<link rel="stylesheet" href="styles.css"><h1>Hi</h1>',
    );
    await writeFile(join(dir, 'styles.css'), 'h1 { color: hotpink; }');

    const server = new PreviewServer();
    await server.start();
    try {
      const htmlUrl = server.urlFor(dir, 'index.html');
      expect(htmlUrl).toBeTruthy();

      const htmlRes = await fetch(htmlUrl!);
      expect(htmlRes.status).toBe(200);
      expect(htmlRes.headers.get('content-type')).toContain('text/html');
      expect(await htmlRes.text()).toContain('<h1>Hi</h1>');

      const cssRes = await fetch(new URL('styles.css', htmlUrl!));
      expect(cssRes.status).toBe(200);
      expect(cssRes.headers.get('content-type')).toContain('text/css');

      const escapeUrl = htmlUrl!.replace('index.html', '..%2F..%2Fpackage.json');
      const escapeRes = await fetch(escapeUrl);
      expect(escapeRes.status).toBe(403);
    } finally {
      server.stop();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
