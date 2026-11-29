import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { luna } from '../../ipc/luna';
import { useNotificationsStore } from '../notifications/notifications.store';
import { useOrchestratorStore } from '../orchestrator/orchestrator.store';
import { useSessionStore } from './session.store';

/** Subscribes once to main-process session and orchestrator events and feeds the stores. */
export function useSessionEvents(): void {
  const { t } = useTranslation();

  useEffect(() => {
    const offSession = luna.session.onEvent((e) => {
      const notify = useNotificationsStore.getState().notify;
      if (e.localId.startsWith('orch-') && e.event.type === 'permission_request') {
        useOrchestratorStore.getState().pushWorkerPermission(e.localId, e.event.request);
        notify({
          tone: 'attention',
          title: t('notifications.permissionTitle'),
          body: t('notifications.permissionBody'),
        });
        return;
      }
      useSessionStore.getState().handleEvent(e);
      if (e.localId.startsWith('orch-')) return;
      if (e.event.type === 'permission_request') {
        notify({
          tone: 'attention',
          title: t('notifications.permissionTitle'),
          body: t('notifications.permissionBody'),
        });
      } else if (e.event.type === 'turn_completed') {
        notify(
          e.event.isError
            ? {
                tone: 'error',
                title: t('notifications.errorTitle'),
                body: t('notifications.errorBody'),
              }
            : {
                tone: 'done',
                title: t('notifications.doneTitle'),
                body: t('notifications.doneBody'),
              },
        );
      }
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
  }, [t]);
}
