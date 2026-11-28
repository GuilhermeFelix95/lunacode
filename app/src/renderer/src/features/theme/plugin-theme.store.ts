import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface PluginThemeState {
  /** `pluginId:themeId`, or null for the Luna default. */
  selected: string | null;
  select(key: string | null): void;
}

export const themeKey = (pluginId: string, themeId: string): string => `${pluginId}:${themeId}`;

export const usePluginThemeStore = create<PluginThemeState>()(
  persist((set) => ({ selected: null, select: (selected) => set({ selected }) }), {
    name: 'luna-plugin-theme',
  }),
);
