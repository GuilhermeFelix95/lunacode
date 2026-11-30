import { create } from 'zustand';
import type { ImageAttachment, PermissionDecision, SessionEnvelope } from '@luna/shared';
import { luna } from '../../ipc/luna';
import { useOrchestratorStore } from '../orchestrator/orchestrator.store';
import { useWorkspaceStore } from '../workspace/workspace.store';
import {
  addUserMessage,
  applySessionEvent,
  initialSessionState,
  resolvePermission,
  type SessionState,
} from './session.reducer';

export interface QueuedMessage {
  id: string;
  text: string;
  outgoing?: string;
  images?: ImageAttachment[];
}

export interface SessionEntry extends SessionState {
  localId: string;
  cliId: string;
  cwd: string;
  /** Effort level chosen in this session; null while the CLI default applies. */
  effort: string | null;
  /** Model chosen in this session; null while the CLI default applies. */
  model: string | null;
  /** Unsent text stays in memory and is excluded from layout persistence. */
  draftText: string;
  draft: boolean;
  connected: boolean;
  restoring: boolean;
  interrupted: boolean;
  /** Messages typed while the agent was busy, sent in order as each turn ends. Memory only. */
  queue: QueuedMessage[];
  nativeSessionId?: string;
  pendingFolder?: string;
  restoreError?: string;
}

interface SessionsStore {
  sessions: Record<string, SessionEntry>;
  activeId: string | null;
  initialized: boolean;
  onboardingComplete: boolean;
  initializationError: boolean;
  persistenceError: boolean;
  retryPersistence(): void;
  initialize(): Promise<void>;
  finishOnboarding(cliId: string, cwd: string): void;
  changeDraftCli(localId: string, cliId: string): void;
  setDraftText(localId: string, text: string): void;
  retryRestore(localId: string, folder?: string): Promise<void>;
  locateProject(localId: string, cwd: string): Promise<void>;
  start(
    cliId: string,
    cwd: string,
    permissionMode?: string,
    options?: { model?: string | null; effort?: string | null },
  ): Promise<void>;
  select(localId: string): void;
  handleEvent(envelope: SessionEnvelope): void;
  /** `text` is shown in the chat; `outgoing` (when given) is what the CLI receives instead. */
  send(localId: string, text: string, outgoing?: string, images?: ImageAttachment[]): Promise<void>;
  respond(localId: string, requestId: string, decision: PermissionDecision): Promise<void>;
  /** Holds a message until the agent is free. */
  enqueue(localId: string, text: string, outgoing?: string, images?: ImageAttachment[]): void;
  removeQueued(localId: string, id: string): void;
  /** Stops the current turn and sends this queued message next. */
  sendNow(localId: string, id: string): Promise<void>;
  /** Restores a user message back to the draft box and trims later items from the view. */
  rewindTo(localId: string, itemId: string): void;
  interrupt(localId: string): Promise<void>;
  setPermissionMode(localId: string, modeId: string): Promise<void>;
  setEffort(localId: string, effortId: string): Promise<void>;
  setModel(localId: string, modelId: string): Promise<void>;
  close(localId: string): Promise<void>;
}

const restoringIds = new Set<string>();
export const useSessionStore = create<SessionsStore>()((set, get) => {
  const update = (localId: string, fn: (s: SessionEntry) => SessionEntry): void =>
    set((state) => {
      const current = state.sessions[localId];
      return current ? { sessions: { ...state.sessions, [localId]: fn(current) } } : state;
    });

  return {
    sessions: {},
    activeId: null,
    initialized: false,
    onboardingComplete: false,
    initializationError: false,
    persistenceError: false,

    retryPersistence() {
      savedLayout = '';
      set({ persistenceError: false });
    },

    async initialize() {
      set({ initializationError: false });
      try {
        const layout = await luna.conversationLayout.load();
        const sessions: Record<string, SessionEntry> = {};
        for (const item of layout.sessions) {
          sessions[item.localId] = {
            ...initialSessionState(null),
            localId: item.localId,
            cliId: item.cliId,
            cwd: item.folder,
            permissionMode: item.permissionMode ?? null,
            effort: item.effort ?? null,
            model: item.model ?? null,
            draftText: '',
            draft: !item.nativeSessionId,
            connected: false,
            restoring: Boolean(item.nativeSessionId),
            interrupted: item.interrupted,
            queue: [],
            ...(item.nativeSessionId && { nativeSessionId: item.nativeSessionId }),
          };
        }
        set({
          sessions,
          activeId: layout.activeLocalId,
          onboardingComplete: layout.onboardingComplete,
          initialized: true,
        });
        const active = layout.activeLocalId ? sessions[layout.activeLocalId] : undefined;
        if (active?.draft) {
          void luna.session
            .warm?.({
              cliId: active.cliId,
              cwd: active.cwd,
              localId: active.localId,
              ...(active.permissionMode !== null && { permissionMode: active.permissionMode }),
            })
            .catch(() => undefined);
        }
        await Promise.all(
          layout.sessions
            .filter((item) => item.nativeSessionId)
            .map((item) => get().retryRestore(item.localId)),
        );
      } catch {
        set({ initializationError: true });
      }
    },

    finishOnboarding(cliId, cwd) {
      const localId = crypto.randomUUID();
      set((state) => ({
        onboardingComplete: true,
        activeId: localId,
        sessions: {
          ...state.sessions,
          [localId]: {
            ...initialSessionState(null),
            localId,
            cliId,
            cwd,
            effort: null,
            model: null,
            draftText: '',
            draft: true,
            connected: false,
            restoring: false,
            interrupted: false,
            queue: [],
          },
        },
      }));
    },

    changeDraftCli(localId, cliId) {
      update(localId, (s) =>
        s.draft && !s.busy ? { ...s, cliId, permissionMode: null, effort: null, model: null } : s,
      );
    },

    setDraftText(localId, text) {
      update(localId, (s) => ({ ...s, draftText: text }));
    },

    async retryRestore(localId, folder) {
      const session = get().sessions[localId];
      if (!session || session.connected || restoringIds.has(localId)) return;
      if (!session.nativeSessionId) {
        update(localId, (s) => ({ ...s, ...(folder && { cwd: folder }), restoreError: undefined }));
        return;
      }
      restoringIds.add(localId);
      update(localId, (s) => ({
        ...s,
        restoring: true,
        restoreError: undefined,
        pendingFolder: folder,
      }));
      try {
        await luna.session.close(localId);
        if (!get().sessions[localId]) return;
        await luna.session.start({
          cliId: session.cliId,
          cwd: folder ?? session.cwd,
          localId,
          resumeSessionId: session.nativeSessionId,
          ...(session.permissionMode && { permissionMode: session.permissionMode }),
        });
        if (!get().sessions[localId]) {
          await luna.session.close(localId);
          return;
        }
        update(localId, (s) => (s.restoreError ? s : { ...s, connected: true }));
        if (session.effort) await luna.session.setEffort(localId, session.effort).catch(() => {});
        if (session.model) await luna.session.setModel(localId, session.model).catch(() => {});
      } catch {
        update(localId, (s) => ({
          ...s,
          restoring: false,
          pendingFolder: undefined,
          restoreError: 'restore',
        }));
      } finally {
        restoringIds.delete(localId);
      }
    },

    async locateProject(localId, cwd) {
      await get().retryRestore(localId, cwd);
    },

    async start(cliId, cwd, permissionMode, options) {
      const localId = crypto.randomUUID();
      const entry: SessionEntry = {
        ...initialSessionState(permissionMode ?? null),
        localId,
        cliId,
        cwd,
        effort: options?.effort ?? null,
        model: options?.model ?? null,
        draftText: '',
        draft: true,
        connected: false,
        restoring: false,
        interrupted: false,
        queue: [],
      };
      set((state) => ({ sessions: { ...state.sessions, [localId]: entry }, activeId: localId }));
      void luna.session
        .warm?.({
          cliId,
          cwd,
          localId,
          ...(permissionMode !== undefined && { permissionMode }),
        })
        .catch(() => undefined);
    },

    select(localId) {
      set((state) => (state.sessions[localId] ? { activeId: localId } : state));
    },

    handleEvent({ localId, event }) {
      update(localId, (s) => ({
        ...s,
        ...(event.type === 'error' &&
        (s.restoring || (!s.nativeSessionId && s.busy) || (s.nativeSessionId && !s.busy))
          ? {}
          : applySessionEvent(s, event)),
        ...(event.type === 'session_started' && {
          nativeSessionId: event.sessionId,
          restoring: s.nativeSessionId ? s.restoring : false,
        }),
        ...(event.type === 'history' && {
          restoring: false,
          cwd: s.pendingFolder ?? s.cwd,
          pendingFolder: undefined,
        }),
        ...(event.type === 'turn_completed' && { interrupted: false }),
        ...(event.type === 'error' &&
          (s.restoring || (!s.nativeSessionId && s.busy) || (s.nativeSessionId && !s.busy)) && {
            restoring: false,
            connected: false,
            busy: false,
            pendingFolder: undefined,
            restoreError: 'restore',
          }),
      }));
      if (event.type !== 'turn_completed') return;
      const next = get().sessions[localId]?.queue[0];
      if (!next) return;
      get().removeQueued(localId, next.id);
      void get().send(localId, next.text, next.outgoing, next.images);
    },

    enqueue(localId, text, outgoing, images) {
      const item: QueuedMessage = {
        id: crypto.randomUUID(),
        text,
        ...(outgoing && { outgoing }),
        ...(images?.length && { images }),
      };
      update(localId, (s) => ({ ...s, queue: [...s.queue, item] }));
    },

    removeQueued(localId, id) {
      update(localId, (s) => ({ ...s, queue: s.queue.filter((q) => q.id !== id) }));
    },

    async sendNow(localId, id) {
      update(localId, (s) => {
        const item = s.queue.find((q) => q.id === id);
        return item ? { ...s, queue: [item, ...s.queue.filter((q) => q.id !== id)] } : s;
      });
      await get().interrupt(localId);
    },

    rewindTo(localId, itemId) {
      update(localId, (s) => {
        if (s.busy) return s;
        const idx = s.items.findIndex((i) => i.id === itemId && i.kind === 'user');
        if (idx < 0) return s;
        const target = s.items[idx];
        if (!target || target.kind !== 'user') return s;
        return {
          ...s,
          draftText: target.text,
          items: s.items.slice(0, idx),
        };
      });
    },

    async send(localId, text, outgoing, images) {
      const session = get().sessions[localId];
      if (!session || session.restoring || session.restoreError) return;
      update(localId, (s) => ({ ...s, ...addUserMessage(s, text, images) }));
      try {
        if (session.draft || !session.connected) {
          await luna.session.start({
            cliId: session.cliId,
            cwd: session.cwd,
            localId,
            ...(!session.draft &&
              session.nativeSessionId && { resumeSessionId: session.nativeSessionId }),
            ...(session.permissionMode && { permissionMode: session.permissionMode }),
          });
          if (!get().sessions[localId]) {
            await luna.session.close(localId);
            return;
          }
          if (get().sessions[localId]?.restoreError) return;
          update(localId, (s) => ({ ...s, draft: false, connected: true, interrupted: true }));
          if (session.effort) await luna.session.setEffort(localId, session.effort).catch(() => {});
          if (session.model) await luna.session.setModel(localId, session.model).catch(() => {});
        }
        update(localId, (s) => ({ ...s, interrupted: true }));
        const finalText = useOrchestratorStore
          .getState()
          .decorateOutgoing(localId, outgoing ?? text);
        if (images?.length) await luna.session.send(localId, finalText, images);
        else await luna.session.send(localId, finalText);
      } catch {
        update(localId, (s) => ({ ...s, busy: false, restoreError: 'start' }));
      }
    },

    async respond(localId, requestId, decision) {
      await luna.session.respondToPermission(localId, requestId, decision);
      useOrchestratorStore.getState().clearWorkerPermission(localId, requestId);
      const outcome = decision.behavior === 'allow' ? 'allowed' : 'denied';
      update(localId, (s) => ({ ...s, ...resolvePermission(s, requestId, outcome) }));
    },

    interrupt: (localId) => luna.session.interrupt(localId),

    async setPermissionMode(localId, modeId) {
      const session = get().sessions[localId];
      if (!session) return;
      const prev = session.permissionMode;
      if (prev === modeId) return;
      update(localId, (s) => ({ ...s, permissionMode: modeId }));
      if (session.draft || !session.connected) return;
      try {
        await luna.session.setPermissionMode(localId, modeId);
      } catch {
        update(localId, (s) => (s.permissionMode === modeId ? { ...s, permissionMode: prev } : s));
      }
    },

    async setModel(localId, modelId) {
      const session = get().sessions[localId];
      if (!session) return;
      const prev = session.model;
      if (prev === modelId) return;
      update(localId, (s) => ({ ...s, model: modelId }));
      if (session.draft || !session.connected) return;
      try {
        await luna.session.setModel(localId, modelId);
      } catch {
        update(localId, (s) => (s.model === modelId ? { ...s, model: prev } : s));
      }
    },

    async setEffort(localId, effortId) {
      const session = get().sessions[localId];
      if (!session) return;
      const prev = session.effort;
      if (prev === effortId) return;
      update(localId, (s) => ({ ...s, effort: effortId }));
      if (session.draft || !session.connected) return;
      try {
        await luna.session.setEffort(localId, effortId);
      } catch {
        update(localId, (s) => (s.effort === effortId ? { ...s, effort: prev } : s));
      }
    },

    async close(localId) {
      useWorkspaceStore.getState().forget(localId);
      set((state) => {
        const closing = state.sessions[localId];
        const rest = { ...state.sessions };
        delete rest[localId];
        if (state.activeId !== localId || !closing) return { sessions: rest };
        // Closing the active agent hands focus to its left neighbour in the project (or the
        // next one), then to any other project, so the remaining agents never disappear.
        const ids = Object.keys(state.sessions);
        const siblings = ids.filter((id) => state.sessions[id]?.cwd === closing.cwd);
        const at = siblings.indexOf(localId);
        const next =
          siblings[at - 1] ?? siblings[at + 1] ?? ids.find((id) => id !== localId) ?? null;
        return { sessions: rest, activeId: next };
      });
      await luna.session.close(localId);
    },
  };
});

let savedLayout = '';
useSessionStore.subscribe((state) => {
  if (!state.initialized) return;
  const layout = {
    sessions: Object.values(state.sessions).map((session) => ({
      cliId: session.cliId,
      folder: session.cwd,
      localId: session.localId,
      interrupted: session.interrupted,
      ...(session.permissionMode && { permissionMode: session.permissionMode }),
      ...(session.effort && { effort: session.effort }),
      ...(session.model && { model: session.model }),
      ...(session.nativeSessionId && { nativeSessionId: session.nativeSessionId }),
    })),
    activeLocalId: state.activeId,
    onboardingComplete: state.onboardingComplete,
  };
  const serialized = JSON.stringify(layout);
  if (serialized === savedLayout) return;
  savedLayout = serialized;
  void luna.conversationLayout.save(layout).catch(() => {
    useSessionStore.setState({ persistenceError: true });
  });
});
