import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface LayoutState {
  sidebarOpen: boolean;
  /** Not persisted: the right panel starts collapsed on every launch. */
  panelOpen: boolean;
  /** Not persisted: the folder the explorer should expand next. */
  reveal: { path: string } | null;
  /** Opens the right panel on the file tree with this folder expanded. */
  revealFolder(path: string): void;
  toggleSidebar(): void;
  togglePanel(): void;
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      panelOpen: false,
      reveal: null,
      revealFolder: (path) => set({ panelOpen: true, reveal: { path } }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      togglePanel: () => set((s) => ({ panelOpen: !s.panelOpen })),
    }),
    { name: 'luna-layout', partialize: (s) => ({ sidebarOpen: s.sidebarOpen }) },
  ),
);
