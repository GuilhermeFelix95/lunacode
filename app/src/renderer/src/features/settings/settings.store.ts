import { create } from 'zustand';

export type SettingsSection = 'general' | 'appearance' | 'agents' | 'plugins';

interface SettingsStore {
  open: boolean;
  section: SettingsSection;
  show(section?: SettingsSection): void;
  hide(): void;
  select(section: SettingsSection): void;
}

export const useSettingsStore = create<SettingsStore>()((set) => ({
  open: false,
  section: 'general',
  show: (section) => set((s) => ({ open: true, section: section ?? s.section })),
  hide: () => set({ open: false }),
  select: (section) => set({ section }),
}));
