import { create } from 'zustand';
import { luna } from '../../ipc/luna';
import { diffTabPath } from '../git/unified-diff';
import { SETTINGS_TAB } from '../settings/settings.store';
import {
  activeAfterClose,
  diskChange,
  emptyTabs,
  newFile,
  withRead,
  type OpenFile,
  type SessionTabs,
} from './workspace.logic';

interface WorkspaceStore {
  bySession: Record<string, SessionTabs>;
  open(localId: string, root: string, path: string, force?: boolean): Promise<void>;
  /** Opens the read-only diff of a changed file as a tab. */
  openDiff(localId: string, path: string): void;
  /** Opens Settings as a tab of this session. */
  openSettings(localId: string): void;
  activate(localId: string, path: string | null): void;
  edit(localId: string, path: string, content: string): void;
  save(localId: string, root: string, path: string): Promise<void>;
  /** Removes the tab without asking; the UI asks first when it has unsaved changes. */
  close(localId: string, path: string): void;
  /** Compares the tab with the disk and reacts (silent reload or a warning). */
  checkDisk(localId: string, root: string, path: string): Promise<void>;
  keepMine(localId: string, root: string, path: string): Promise<void>;
  loadTheirs(localId: string, root: string, path: string): Promise<void>;
  clearNotice(localId: string, path: string): void;
  forget(localId: string): void;
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export const useWorkspaceStore = create<WorkspaceStore>()((set, get) => {
  const tabsOf = (id: string): SessionTabs => get().bySession[id] ?? emptyTabs;
  const patch = (id: string, path: string, fn: (f: OpenFile) => OpenFile): void =>
    set((s) => {
      const cur = s.bySession[id];
      if (!cur) return s;
      const tabs = cur.tabs.map((t) => (t.path === path ? fn(t) : t));
      return { bySession: { ...s.bySession, [id]: { ...cur, tabs } } };
    });
  const find = (id: string, path: string): OpenFile | undefined =>
    tabsOf(id).tabs.find((t) => t.path === path);

  async function load(id: string, root: string, path: string, force: boolean): Promise<void> {
    try {
      const result = await luna.fs.read(root, path, force);
      patch(id, path, (f) => withRead(f, result));
    } catch (e) {
      patch(id, path, (f) => ({ ...f, status: 'error', error: message(e) }));
    }
  }

  return {
    bySession: {},

    async open(id, root, path, force = false) {
      const existing = find(id, path);
      if (!existing) {
        set((s) => {
          const cur = s.bySession[id] ?? emptyTabs;
          return {
            bySession: {
              ...s.bySession,
              [id]: { tabs: [...cur.tabs, newFile(path)], active: path },
            },
          };
        });
      } else {
        get().activate(id, path);
        if (!force && existing.status !== 'error') return;
        patch(id, path, (f) => ({ ...f, status: 'loading', error: null }));
      }
      await load(id, root, path, force);
    },

    openDiff(id, path) {
      const tab = diffTabPath(path);
      set((s) => {
        const cur = s.bySession[id] ?? emptyTabs;
        const tabs = cur.tabs.some((t) => t.path === tab)
          ? cur.tabs
          : [...cur.tabs, { ...newFile(tab), status: 'ready' as const }];
        return { bySession: { ...s.bySession, [id]: { tabs, active: tab } } };
      });
    },

    openSettings(id) {
      set((s) => {
        const cur = s.bySession[id] ?? emptyTabs;
        const tabs = cur.tabs.some((t) => t.path === SETTINGS_TAB)
          ? cur.tabs
          : [...cur.tabs, { ...newFile(SETTINGS_TAB), status: 'ready' as const }];
        return { bySession: { ...s.bySession, [id]: { tabs, active: SETTINGS_TAB } } };
      });
    },

    activate(id, path) {
      set((s) => {
        const cur = s.bySession[id] ?? emptyTabs;
        return { bySession: { ...s.bySession, [id]: { ...cur, active: path } } };
      });
    },

    edit(id, path, content) {
      patch(id, path, (f) => (f.readOnly ? f : { ...f, content, reloaded: false }));
    },

    async save(id, root, path) {
      const file = find(id, path);
      if (!file || file.status !== 'ready' || file.readOnly || file.saving) return;
      const content = file.content;
      patch(id, path, (f) => ({ ...f, saving: true, error: null }));
      try {
        const { mtimeMs } = await luna.fs.write(root, path, content);
        patch(id, path, (f) => ({
          ...f,
          saving: false,
          saved: content,
          mtimeMs,
          disk: 'ok',
        }));
      } catch (e) {
        patch(id, path, (f) => ({ ...f, saving: false, error: message(e) }));
      }
    },

    close(id, path) {
      set((s) => {
        const cur = s.bySession[id];
        if (!cur) return s;
        const active = cur.active === path ? activeAfterClose(cur.tabs, path) : cur.active;
        const tabs = cur.tabs.filter((t) => t.path !== path);
        return { bySession: { ...s.bySession, [id]: { tabs, active } } };
      });
    },

    async checkDisk(id, root, path) {
      const file = find(id, path);
      if (!file) return;
      let onDisk: Awaited<ReturnType<typeof luna.fs.stat>>;
      try {
        onDisk = await luna.fs.stat(root, path);
      } catch {
        return;
      }
      const current = find(id, path);
      if (!current) return;
      const change = diskChange(current, onDisk);
      if (change === 'deleted') patch(id, path, (f) => ({ ...f, disk: 'deleted' }));
      else if (change === 'changed')
        patch(id, path, (f) => ({ ...f, disk: 'changed', reloaded: false }));
      else if (change === 'reload') {
        await load(id, root, path, false);
        patch(id, path, (f) => ({ ...f, reloaded: true }));
      }
    },

    async keepMine(id, root, path) {
      const onDisk = await luna.fs.stat(root, path);
      patch(id, path, (f) => ({
        ...f,
        disk: 'ok',
        mtimeMs: onDisk.exists ? onDisk.mtimeMs : f.mtimeMs,
      }));
    },

    async loadTheirs(id, root, path) {
      await load(id, root, path, false);
    },

    clearNotice(id, path) {
      patch(id, path, (f) => ({ ...f, reloaded: false }));
    },

    forget(id) {
      set((s) => {
        const rest = { ...s.bySession };
        delete rest[id];
        return { bySession: rest };
      });
    },
  };
});
