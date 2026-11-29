import { useEffect } from 'react';
import { create } from 'zustand';

interface OverlayState {
  count: number;
  add(delta: number): void;
}

const useOverlayStore = create<OverlayState>()((set) => ({
  count: 0,
  add: (delta) => set((s) => ({ count: s.count + delta })),
}));

/** Marks a menu, dialog or popover as open while `active`, so native views can step aside. */
export function useOverlay(active = true): void {
  const add = useOverlayStore((s) => s.add);
  useEffect(() => {
    if (!active) return;
    add(1);
    return () => add(-1);
  }, [active, add]);
}

/** True while any overlay is open. */
export const useOverlayOpen = (): boolean => useOverlayStore((s) => s.count > 0);
