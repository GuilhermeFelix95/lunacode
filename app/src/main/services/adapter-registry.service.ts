import type { CliAdapter, CliSummary } from '@luna/shared';

/** Holds the available CLI adapters; the rest of the app only knows their ids. */
export class AdapterRegistry {
  private readonly adapters = new Map<string, CliAdapter>();

  constructor(adapters: readonly CliAdapter[]) {
    for (const adapter of adapters) this.adapters.set(adapter.id, adapter);
  }

  get(id: string): CliAdapter {
    const adapter = this.adapters.get(id);
    if (!adapter) throw new Error(`Unknown CLI: ${id}`);
    return adapter;
  }

  async list(): Promise<CliSummary[]> {
    return Promise.all(
      [...this.adapters.values()].map(async (adapter) => ({
        id: adapter.id,
        displayName: adapter.displayName,
        capabilities: adapter.capabilities,
        permissionModes: adapter.permissionModes,
        effortLevels: adapter.effortLevels,
        detection: await adapter.detect(),
      })),
    );
  }
}
