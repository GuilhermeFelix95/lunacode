import { useEffect } from 'react';
import { useSessionStore } from '../session/session.store';

/** Ctrl 1…9 jumps to the nth session; Ctrl Tab / Ctrl Shift Tab cycle through them. */
export function useSessionShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!e.ctrlKey || e.altKey) return;
      const { sessions, activeId, select } = useSessionStore.getState();
      const ids = Object.keys(sessions);
      if (ids.length === 0) return;

      if (/^[1-9]$/.test(e.key) && !e.shiftKey) {
        const id = ids[Number(e.key) - 1];
        if (id) {
          e.preventDefault();
          select(id);
        }
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const index = activeId ? ids.indexOf(activeId) : -1;
        const step = e.shiftKey ? -1 : 1;
        const next = ids[(index + step + ids.length) % ids.length];
        if (next) select(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
