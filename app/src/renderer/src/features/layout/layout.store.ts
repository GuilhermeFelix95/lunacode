import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface LayoutState {
  sidebarOpen: boolean;
  /** Not persisted: the right panel starts collapsed on every launch. */
  panelOpen: boolean;
  /** Not persisted: width of the right panel in px, or null for its default. */
  panelWidth: number | null;
  setPanelWidth(width: number | null): void;
  /** Not persisted: the folder the explorer should expand next. */
  reveal: { path: string } | null;
  /** Opens the right panel on the file tree with this folder expanded. */
  revealFolder(path: string): void;
  /** Not persisted: URL to open next in the built-in browser panel. */
  pendingBrowserUrl: { url: string; nonce: number } | null;
  /** Opens the right panel on the browser tab and navigates to `url`. */
  openBrowserUrl(url: string): void;
  /** Opens the right panel without changing its tab. */
  openPanel(): void;
  toggleSidebar(): void;
  togglePanel(): void;
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      panelOpen: false,
      panelWidth: null,
      setPanelWidth: (panelWidth) => set({ panelWidth }),
      reveal: null,
      revealFolder: (path) => set({ panelOpen: true, reveal: { path } }),
      pendingBrowserUrl: null,
      openBrowserUrl: (url) =>
        set({ panelOpen: true, pendingBrowserUrl: { url, nonce: Date.now() } }),
      openPanel: () => set({ panelOpen: true }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      togglePanel: () => set((s) => ({ panelOpen: !s.panelOpen })),
    }),
    { name: 'luna-layout', partialize: (s) => ({ sidebarOpen: s.sidebarOpen }) },
  ),
);
