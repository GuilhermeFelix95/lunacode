import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface LayoutState {
  sidebarOpen: boolean;
  /** Not persisted: the right panel starts collapsed on every launch. */
  panelOpen: boolean;
  toggleSidebar(): void;
  togglePanel(): void;
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      panelOpen: false,
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      togglePanel: () => set((s) => ({ panelOpen: !s.panelOpen })),
    }),
    { name: 'luna-layout', partialize: (s) => ({ sidebarOpen: s.sidebarOpen }) },
  ),
);
