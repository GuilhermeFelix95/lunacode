import { readFile, writeFile } from 'node:fs/promises';

interface Switchable {
  setEnabled(on: boolean): void;
}

interface Releasable {
  releaseAgentPages(): Promise<void>;
}

/** The on/off switch for agents driving the browser panel. It is on unless the user turned it off. */
export class BrowserAgentControl {
  private on = true;

  constructor(
    private readonly file: string,
    private readonly server: Switchable,
    private readonly pages: Releasable,
  ) {}

  async load(): Promise<void> {
    try {
      const saved: unknown = JSON.parse(await readFile(this.file, 'utf8'));
      if (typeof saved === 'object' && saved !== null && 'enabled' in saved)
        this.on = saved.enabled !== false;
    } catch {
      this.on = true;
    }
    this.server.setEnabled(this.on);
  }

  get(): boolean {
    return this.on;
  }

  async set(on: boolean): Promise<void> {
    this.on = on;
    this.server.setEnabled(on);
    if (!on) await this.pages.releaseAgentPages();
    await writeFile(this.file, JSON.stringify({ enabled: on }), 'utf8');
  }
}
