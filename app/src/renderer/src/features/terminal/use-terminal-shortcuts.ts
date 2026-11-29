import { useEffect } from 'react';
import { useLayoutStore } from '../layout/layout.store';
import { useSessionStore } from '../session/session.store';
import { useTerminalStore } from './terminal.store';

/** Ctrl+` opens and focuses the terminal; Ctrl+Shift+` starts a new one. */
export function useTerminalShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.code !== 'Backquote' || !e.ctrlKey || e.altKey || e.metaKey) return;
      const { activeId, sessions } = useSessionStore.getState();
      const session = activeId ? sessions[activeId] : undefined;
      if (!session) return;
      e.preventDefault();
      useLayoutStore.setState({ panelOpen: true });
      const terminals = useTerminalStore.getState();
      if (e.shiftKey) void terminals.create(session.cwd);
      else void terminals.ensure(session.cwd);
      terminals.requestFocus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
