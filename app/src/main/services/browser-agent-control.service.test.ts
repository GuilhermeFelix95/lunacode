import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowserAgentControl } from './browser-agent-control.service';

let dir = '';
afterEach(() => rm(dir, { recursive: true, force: true }));

async function make() {
  dir = await mkdtemp(join(tmpdir(), 'luna-agent-'));
  const server = { setEnabled: vi.fn() };
  const pages = { releaseAgentPages: vi.fn(async () => undefined) };
  const file = join(dir, 'browser-agent.json');
  return { file, server, pages, control: new BrowserAgentControl(file, server, pages) };
}

describe('BrowserAgentControl', () => {
  it('is on when nothing was saved', async () => {
    const { control, server } = await make();
    await control.load();
    expect(control.get()).toBe(true);
    expect(server.setEnabled).toHaveBeenCalledWith(true);
  });

  it('turning it off frees agent pages and survives a restart', async () => {
    const { control, pages, file, server } = await make();
    await control.set(false);
    expect(pages.releaseAgentPages).toHaveBeenCalled();
    expect(await readFile(file, 'utf8')).toBe('{"enabled":false}');
    const again = new BrowserAgentControl(file, server, pages);
    await again.load();
    expect(again.get()).toBe(false);
  });

  it('falls back to on when the saved file is unreadable', async () => {
    const { control, file } = await make();
    await writeFile(file, 'nope');
    await control.load();
    expect(control.get()).toBe(true);
  });
});
