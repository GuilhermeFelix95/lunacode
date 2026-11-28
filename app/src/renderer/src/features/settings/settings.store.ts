import { create } from 'zustand';

/** Settings tab path inside a session's workspace tabs (like `diff:` tabs). */
export const SETTINGS_TAB = 'settings:';
export const isSettingsTab = (path: string): boolean => path === SETTINGS_TAB;

interface SettingsStore {
  /** Only used when there is no session to hold the tab. */
  standalone: boolean;
  showStandalone(): void;
  hideStandalone(): void;
}

export const useSettingsStore = create<SettingsStore>()((set) => ({
  standalone: false,
  showStandalone: () => set({ standalone: true }),
  hideStandalone: () => set({ standalone: false }),
}));
