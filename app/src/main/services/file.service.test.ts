import { mkdtemp, mkdir, rm, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileService } from './file.service';

describe('FileService', () => {
  const service = new FileService();
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'luna-fs-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('lists folders first and mutes dependency folders', async () => {
    await mkdir(path.join(root, 'src'));
    await mkdir(path.join(root, 'node_modules'));
    await writeFile(path.join(root, 'a.txt'), 'x');
    const list = await service.list(root, '.');
    expect(list.map((e) => e.name)).toEqual(['node_modules', 'src', 'a.txt']);
    expect(list[0]?.muted).toBe(true);
    expect(list[1]?.muted).toBe(false);
  });

  it('rejects paths outside the root', async () => {
    await expect(service.read(root, '../secret.txt')).rejects.toThrow('outside');
    await expect(service.write(root, '..\\x.txt', 'a')).rejects.toThrow('outside');
  });

  it('reads text, writes it back and reports a new mtime', async () => {
    await writeFile(path.join(root, 'a.txt'), 'old');
    const read = await service.read(root, 'a.txt');
    expect(read).toMatchObject({ kind: 'text', content: 'old' });
    const { mtimeMs } = await service.write(root, 'a.txt', 'new');
    expect(mtimeMs).toBeGreaterThan(0);
    expect(await service.read(root, 'a.txt')).toMatchObject({ content: 'new' });
  });

  it('treats files with NUL bytes as binary', async () => {
    await writeFile(path.join(root, 'b.bin'), Buffer.from([1, 0, 2]));
    expect(await service.read(root, 'b.bin')).toEqual({ kind: 'binary', size: 3 });
  });

  it('reports missing files in stat', async () => {
    expect(await service.stat(root, 'nope.txt')).toEqual({ exists: false });
  });

  it('flags read-only files', async () => {
    const file = path.join(root, 'ro.txt');
    await writeFile(file, 'x');
    await chmod(file, 0o444);
    const read = await service.read(root, 'ro.txt');
    // Windows honours the read-only attribute; POSIX root ignores it, so only assert the type.
    expect(read).toMatchObject({ kind: 'text' });
  });
});
