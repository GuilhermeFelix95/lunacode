import { useEffect } from 'react';
import { create } from 'zustand';
import type { UpdateState } from '@luna/shared';
import { luna } from '../../ipc/luna';

interface UpdaterStore {
  state: UpdateState | null;
  hydrated: boolean;
  setState(state: UpdateState): void;
  check(): Promise<void>;
  download(): Promise<void>;
  install(): Promise<void>;
  openRelease(): Promise<void>;
}

export const useUpdaterStore = create<UpdaterStore>()((set) => ({
  state: null,
  hydrated: false,
  setState: (state) => set({ state, hydrated: true }),
  check: async () => {
    const next = await luna.updater.check();
    set({ state: next, hydrated: true });
  },
  download: async () => {
    await luna.updater.download();
  },
  install: async () => {
    await luna.updater.install();
  },
  openRelease: async () => {
    await luna.updater.openRelease();
  },
}));

/** Loads initial updater state and subscribes to main-process update events. */
export function useUpdaterState(): UpdateState | null {
  const state = useUpdaterStore((s) => s.state);
  const hydrated = useUpdaterStore((s) => s.hydrated);
  const setState = useUpdaterStore((s) => s.setState);

  useEffect(() => {
    if (!hydrated) {
      void luna.updater
        .getState()
        .then(setState)
        .catch(() => undefined);
    }
    return luna.updater.onChanged(setState);
  }, [hydrated, setState]);

  return state;
}
