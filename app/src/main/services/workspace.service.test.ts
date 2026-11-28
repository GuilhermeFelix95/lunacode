import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WorkspaceService } from './workspace.service';

describe('WorkspaceService', () => {
  let docs: string;
  beforeEach(async () => {
    docs = await mkdtemp(path.join(tmpdir(), 'luna-ws-'));
  });
  afterEach(async () => {
    await rm(docs, { recursive: true, force: true });
  });

  it('creates an empty Luna Workspace folder inside Documents', async () => {
    const folder = await new WorkspaceService(docs).defaultFolder();
    expect(folder).toBe(path.join(docs, 'Luna Workspace'));
    expect(await readdir(folder)).toEqual([]);
  });

  it('reuses the folder and keeps what is in it', async () => {
    const service = new WorkspaceService(docs);
    const folder = await service.defaultFolder();
    await writeFile(path.join(folder, 'a.txt'), 'x');
    expect(await service.defaultFolder()).toBe(folder);
    expect(await readdir(folder)).toEqual(['a.txt']);
  });
});
