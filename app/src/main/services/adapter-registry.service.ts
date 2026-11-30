import type { CliAdapter, CliSummary } from '@luna/shared';

const CLI_LIST_TTL_MS = 15_000;

/** Holds the available CLI adapters; the rest of the app only knows their ids. */
export class AdapterRegistry {
  private readonly adapters = new Map<string, CliAdapter>();
  private inFlight: Promise<CliSummary[]> | null = null;
  private cached: { value: CliSummary[]; at: number } | null = null;

  constructor(adapters: readonly CliAdapter[]) {
    for (const adapter of adapters) this.adapters.set(adapter.id, adapter);
  }

  get(id: string): CliAdapter {
    const adapter = this.adapters.get(id);
    if (!adapter) throw new Error(`Unknown CLI: ${id}`);
    return adapter;
  }

  /** Starts CLI detection in the background so the first renderer query resolves faster. */
  prewarm(): void {
    void this.list().catch(() => undefined);
  }

  async list(): Promise<CliSummary[]> {
    if (this.cached && Date.now() - this.cached.at < CLI_LIST_TTL_MS) {
      return this.cached.value;
    }
    if (this.inFlight) return this.inFlight;
    this.inFlight = Promise.all(
      [...this.adapters.values()].map(async (adapter) => ({
        id: adapter.id,
        displayName: adapter.displayName,
        capabilities: adapter.capabilities,
        permissionModes: adapter.permissionModes,
        effortLevels: adapter.effortLevels,
        detection: await adapter.detect(),
      })),
    )
      .then((value) => {
        this.cached = { value, at: Date.now() };
        return value;
      })
      .finally(() => {
        this.inFlight = null;
      });
    return this.inFlight;
  }
}
