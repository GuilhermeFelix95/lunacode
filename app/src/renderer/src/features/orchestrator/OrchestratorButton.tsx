import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Workflow } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { useSessionStore, type SessionEntry } from '../session/session.store';
import { OrchestratorModal } from './OrchestratorModal';
import { useOrchestratorStore } from './orchestrator.store';

/** Header button: opens the Orchestrator setup modal (Portal) to launch a ready Maestro session. */
export function OrchestratorButton({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const start = useSessionStore((s) => s.start);
  const setModel = useSessionStore((s) => s.setModel);
  const setEffort = useSessionStore((s) => s.setEffort);
  const config = useOrchestratorStore((s) => s.configBySession[session.localId]);
  const setConfig = useOrchestratorStore((s) => s.setConfig);
  const saveLastSetup = useOrchestratorStore((s) => s.saveLastSetup);
  const activeCount = config?.enabled ? config.roles.length : 0;

  return (
    <>
      <Button
        variant={activeCount > 0 ? 'secondary' : 'ghost'}
        iconOnly={activeCount === 0}
        aria-label={t('orchestrator.title')}
        title={t('orchestrator.title')}
        disabled={session.restoring}
        onClick={() => setOpen(true)}
      >
        <Workflow size={15} strokeWidth={1.75} aria-hidden="true" />
        {activeCount > 0 && <span>{activeCount}</span>}
      </Button>
      {open && (
        <OrchestratorModal
          cwd={session.cwd}
          defaultMaestroCliId={session.cliId}
          onConfirm={(setup) => {
            saveLastSetup(setup);
            setOpen(false);
            void start(
              setup.maestroCliId,
              session.cwd,
              setup.maestroPermissionMode ?? session.permissionMode ?? undefined,
            ).then(async () => {
              const newId = useSessionStore.getState().activeId;
              if (!newId) return;
              if (setup.maestroModelId) await setModel(newId, setup.maestroModelId);
              if (setup.maestroEffortId) await setEffort(newId, setup.maestroEffortId);
              await setConfig(newId, { enabled: true, roles: setup.roles });
            });
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
