import type { TerminalShell } from '@luna/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { luna } from '../../ipc/luna';
import { disposeTerminal, registerTerminal } from './terminal-registry';

export interface TerminalTab {
  id: string;
  cwd: string;
  title: string;
  /** Null while the shell runs. */
  exitCode: number | null;
}

interface TerminalState {
  tabs: TerminalTab[];
  activeByCwd: Record<string, string>;
  shells: TerminalShell[];
  /** The shell new terminals use; empty means the first one detected. */
  shellId: string;
  /** Bumped by the shortcuts so the panel opens on the terminal and focuses it. */
  focusRequest: number;
  error: string | null;
  /** Tab waiting for the user to confirm closing it while a program runs in it. */
  pendingClose: string | null;
  loadShells(): Promise<void>;
  setShell(id: string): void;
  create(cwd: string): Promise<void>;
  /** Starts a terminal for the folder unless it already has one. */
  ensure(cwd: string): Promise<void>;
  close(id: string): void;
  /** Closes the tab, or asks first when a program is still running in it. */
  requestClose(id: string): Promise<void>;
  cancelClose(): void;
  setActive(cwd: string, id: string): void;
  requestFocus(): void;
}

/** Folders whose first terminal is still being created. */
const starting = new Set<string>();

export const useTerminalStore = create<TerminalState>()(
  persist(
    (set, get) => ({
      tabs: [],
      activeByCwd: {},
      shells: [],
      shellId: '',
      focusRequest: 0,
      error: null,
      pendingClose: null,
      loadShells: async () => {
        const shells = await luna.terminal.shells();
        set({ shells });
      },
      setShell: (shellId) => set({ shellId }),
      create: async (cwd) => {
        starting.add(cwd);
        try {
          const { id, shellName } = await luna.terminal.create({
            cwd,
            shellId: get().shellId || undefined,
            cols: 80,
            rows: 24,
          });
          registerTerminal(id);
          set((s) => {
            const same = s.tabs.filter((t) => t.cwd === cwd && t.title.startsWith(shellName));
            const title = same.length ? `${shellName} ${same.length + 1}` : shellName;
            return {
              error: null,
              tabs: [...s.tabs, { id, cwd, title, exitCode: null }],
              activeByCwd: { ...s.activeByCwd, [cwd]: id },
            };
          });
        } catch {
          set({ error: 'create' });
        } finally {
          starting.delete(cwd);
        }
      },
      ensure: async (cwd) => {
        if (starting.has(cwd) || get().tabs.some((t) => t.cwd === cwd)) return;
        await get().create(cwd);
      },
      close: (id) => {
        void luna.terminal.kill(id);
        disposeTerminal(id);
        set((s) => {
          const closed = s.tabs.find((t) => t.id === id);
          const tabs = s.tabs.filter((t) => t.id !== id);
          const pendingClose = s.pendingClose === id ? null : s.pendingClose;
          if (!closed || s.activeByCwd[closed.cwd] !== id) return { tabs, pendingClose };
          const next = tabs.filter((t) => t.cwd === closed.cwd).at(-1);
          const activeByCwd = { ...s.activeByCwd };
          if (next) activeByCwd[closed.cwd] = next.id;
          else delete activeByCwd[closed.cwd];
          return { tabs, activeByCwd, pendingClose };
        });
      },
      requestClose: async (id) => {
        const tab = get().tabs.find((t) => t.id === id);
        const busy = tab?.exitCode === null && (await luna.terminal.busy(id).catch(() => false));
        if (busy) set({ pendingClose: id });
        else get().close(id);
      },
      cancelClose: () => set({ pendingClose: null }),
      setActive: (cwd, id) => set((s) => ({ activeByCwd: { ...s.activeByCwd, [cwd]: id } })),
      requestFocus: () => set((s) => ({ focusRequest: s.focusRequest + 1 })),
    }),
    { name: 'luna-terminal', partialize: (s) => ({ shellId: s.shellId }) },
  ),
);

luna.terminal.onExit(({ id, exitCode }) => {
  const { tabs, close } = useTerminalStore.getState();
  if (!tabs.some((t) => t.id === id)) return;
  // A clean `exit` closes the tab; a failure keeps its output on screen.
  if (exitCode === 0) close(id);
  else useTerminalStore.setState({ tabs: tabs.map((t) => (t.id === id ? { ...t, exitCode } : t)) });
});
