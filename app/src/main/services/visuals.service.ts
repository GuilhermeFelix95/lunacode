import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Visual, VisualsChange } from '@luna/shared';

export const MAX_VISUAL_BYTES = 512 * 1024;
const MAX_TITLE = 120;
/** Older visuals of a session beyond this many are dropped, so the folder cannot grow forever. */
const MAX_PER_SESSION = 50;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export const isSafeId = (id: string): boolean => SAFE_ID.test(id);

/**
 * The pages agents show in Luna Visuals. One folder per session under `dir`: an `index.json`
 * with the list and one `<id>.html` per visual. Ids are checked, so nothing leaves that folder.
 */
export class VisualsService {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly dir: string,
    private readonly onChange: (change: VisualsChange) => void = () => undefined,
  ) {}

  /** Creates a visual, or replaces the one with the same `id`. */
  async show(
    sessionId: string,
    input: { title: string; html: string; id?: string },
  ): Promise<Visual> {
    const title = input.title.trim();
    if (!title) throw new Error('Missing "title".');
    if (!isSafeId(sessionId)) throw new Error('Unknown session.');
    if (input.id !== undefined && !isSafeId(input.id)) {
      throw new Error('"id" may only have letters, digits, "-" and "_" (up to 64).');
    }
    if (Buffer.byteLength(input.html) > MAX_VISUAL_BYTES) {
      throw new Error(`The page is over ${MAX_VISUAL_BYTES / 1024} KB. Make it smaller.`);
    }
    if (!input.html.trim()) throw new Error('Missing "html".');
    return this.exclusive(async () => {
      const list = await this.read(sessionId);
      const id = input.id ?? randomUUID().slice(0, 8);
      const now = Date.now();
      const existing = list.find((v) => v.id === id);
      const visual: Visual = {
        id,
        title: title.slice(0, MAX_TITLE),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await this.write(sessionId, id, input.html);
      const next = [visual, ...list.filter((v) => v.id !== id)];
      for (const old of next.splice(MAX_PER_SESSION)) {
        await rm(this.file(sessionId, old.id), { force: true });
      }
      await this.save(sessionId, next);
      this.onChange({ sessionId, shown: id });
      return visual;
    });
  }

  list(sessionId: string): Promise<Visual[]> {
    return isSafeId(sessionId) ? this.read(sessionId) : Promise.resolve([]);
  }

  async get(sessionId: string, id: string): Promise<string | null> {
    if (!isSafeId(sessionId) || !isSafeId(id)) return null;
    try {
      return await readFile(this.file(sessionId, id), 'utf8');
    } catch {
      return null;
    }
  }

  remove(sessionId: string, id: string): Promise<void> {
    if (!isSafeId(sessionId) || !isSafeId(id)) return Promise.resolve();
    return this.exclusive(async () => {
      const list = await this.read(sessionId);
      await rm(this.file(sessionId, id), { force: true });
      await this.save(
        sessionId,
        list.filter((v) => v.id !== id),
      );
      this.onChange({ sessionId });
    });
  }

  private file(sessionId: string, id: string): string {
    return join(this.dir, sessionId, `${id}.html`);
  }

  private async read(sessionId: string): Promise<Visual[]> {
    try {
      const parsed: unknown = JSON.parse(
        await readFile(join(this.dir, sessionId, 'index.json'), 'utf8'),
      );
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (v): v is Visual =>
          typeof v === 'object' &&
          v !== null &&
          typeof (v as Visual).id === 'string' &&
          isSafeId((v as Visual).id) &&
          typeof (v as Visual).title === 'string',
      );
    } catch {
      return [];
    }
  }

  private async write(sessionId: string, id: string, html: string): Promise<void> {
    await mkdir(join(this.dir, sessionId), { recursive: true });
    await writeFile(this.file(sessionId, id), html, 'utf8');
  }

  private async save(sessionId: string, list: Visual[]): Promise<void> {
    const index = join(this.dir, sessionId, 'index.json');
    await mkdir(join(this.dir, sessionId), { recursive: true });
    await writeFile(`${index}.tmp`, JSON.stringify(list), 'utf8');
    await rename(`${index}.tmp`, index);
  }

  /** Runs one change at a time, so two calls cannot overwrite each other's list. */
  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => undefined);
    return run;
  }
}
