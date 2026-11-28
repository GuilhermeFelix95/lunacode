import { create } from 'zustand';
import type { PermissionDecision, SessionEnvelope } from '@luna/shared';
import { luna } from '../../ipc/luna';
import { useWorkspaceStore } from '../workspace/workspace.store';
import {
  addUserMessage,
  applySessionEvent,
  initialSessionState,
  resolvePermission,
  type SessionState,
} from './session.reducer';

export interface SessionEntry extends SessionState {
  localId: string;
  cliId: string;
  cwd: string;
  /** Effort level chosen in this session; null while the CLI default applies. */
  effort: string | null;
  /** Model chosen in this session; null while the CLI default applies. */
  model: string | null;
}

interface SessionsStore {
  sessions: Record<string, SessionEntry>;
  activeId: string | null;
  start(cliId: string, cwd: string, permissionMode?: string): Promise<void>;
  select(localId: string): void;
  handleEvent(envelope: SessionEnvelope): void;
  send(localId: string, text: string): Promise<void>;
  respond(localId: string, requestId: string, decision: PermissionDecision): Promise<void>;
  interrupt(localId: string): Promise<void>;
  setPermissionMode(localId: string, modeId: string): Promise<void>;
  setEffort(localId: string, effortId: string): Promise<void>;
  setModel(localId: string, modelId: string): Promise<void>;
  close(localId: string): Promise<void>;
}

export const useSessionStore = create<SessionsStore>()((set) => {
  const update = (localId: string, fn: (s: SessionEntry) => SessionEntry): void =>
    set((state) => {
      const current = state.sessions[localId];
      return current ? { sessions: { ...state.sessions, [localId]: fn(current) } } : state;
    });

  return {
    sessions: {},
    activeId: null,

    async start(cliId, cwd, permissionMode) {
      const { localId } = await luna.session.start({
        cliId,
        cwd,
        ...(permissionMode !== undefined && { permissionMode }),
      });
      const entry: SessionEntry = {
        ...initialSessionState(permissionMode ?? null),
        localId,
        cliId,
        cwd,
        effort: null,
        model: null,
      };
      set((state) => ({ sessions: { ...state.sessions, [localId]: entry }, activeId: localId }));
    },

    select(localId) {
      set((state) => (state.sessions[localId] ? { activeId: localId } : state));
    },

    handleEvent({ localId, event }) {
      update(localId, (s) => ({ ...s, ...applySessionEvent(s, event) }));
    },

    async send(localId, text) {
      update(localId, (s) => ({ ...s, ...addUserMessage(s, text) }));
      await luna.session.send(localId, text);
    },

    async respond(localId, requestId, decision) {
      await luna.session.respondToPermission(localId, requestId, decision);
      const outcome = decision.behavior === 'allow' ? 'allowed' : 'denied';
      update(localId, (s) => ({ ...s, ...resolvePermission(s, requestId, outcome) }));
    },

    interrupt: (localId) => luna.session.interrupt(localId),

    async setPermissionMode(localId, modeId) {
      await luna.session.setPermissionMode(localId, modeId);
      update(localId, (s) => ({ ...s, permissionMode: modeId }));
    },

    async setModel(localId, modelId) {
      await luna.session.setModel(localId, modelId);
      update(localId, (s) => ({ ...s, model: modelId }));
    },

    async setEffort(localId, effortId) {
      await luna.session.setEffort(localId, effortId);
      update(localId, (s) => ({ ...s, effort: effortId }));
    },

    async close(localId) {
      await luna.session.close(localId);
      useWorkspaceStore.getState().forget(localId);
      set((state) => {
        const rest = { ...state.sessions };
        delete rest[localId];
        return { sessions: rest, activeId: state.activeId === localId ? null : state.activeId };
      });
    },
  };
});
