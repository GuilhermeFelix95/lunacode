import { useEffect } from 'react';
import { luna } from '../../ipc/luna';
import { useOrchestratorStore } from '../orchestrator/orchestrator.store';
import { useSessionStore } from './session.store';

/** Subscribes once to main-process session and orchestrator events and feeds the stores. */
export function useSessionEvents(): void {
  useEffect(() => {
    const offSession = luna.session.onEvent((e) => {
      if (e.localId.startsWith('orch-') && e.event.type === 'permission_request') {
        useOrchestratorStore.getState().pushWorkerPermission(e.localId, e.event.request);
        return;
      }
      useSessionStore.getState().handleEvent(e);
    });
    const offTask = luna.orchestrator.onTaskChanged((task) => {
      useOrchestratorStore.getState().upsertTask(task);
    });
    const offConfig = luna.orchestrator.onConfigChanged(({ sessionId, config }) => {
      useOrchestratorStore.getState().applyConfigEvent(sessionId, config);
    });
    return () => {
      offSession();
      offTask();
      offConfig();
    };
  }, []);
}
