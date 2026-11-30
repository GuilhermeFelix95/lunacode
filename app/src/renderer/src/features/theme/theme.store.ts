import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ThemeMode, ThemePreset } from './resolve-theme';

interface ThemeState {
  mode: ThemeMode;
  preset: ThemePreset;
  setMode(mode: ThemeMode): void;
  setPreset(preset: ThemePreset): void;
}

type PersistedTheme = Omit<Partial<ThemeState>, 'mode'> & { mode?: string };

function normalizePersisted(raw: PersistedTheme): Partial<ThemeState> {
  if (raw.mode === 'gta-vi-light') return { ...raw, mode: 'light', preset: 'gta-vi' };
  if (raw.mode === 'gta-vi-dark' || raw.mode === 'gta-vi') {
    return { ...raw, mode: 'dark', preset: 'gta-vi' };
  }
  return raw as Partial<ThemeState>;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      mode: 'system',
      preset: 'luna',
      setMode: (mode) => set({ mode }),
      setPreset: (preset) => set({ preset }),
    }),
    {
      name: 'luna-theme',
      merge: (persisted, current) => ({
        ...current,
        ...normalizePersisted((persisted as PersistedTheme) ?? {}),
      }),
    },
  ),
);
