import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Workflow } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import type { SessionEntry } from '../session/session.store';
import { OrchestratorSetupModal } from './OrchestratorSetupModal';
import { useOrchestratorStore } from './orchestrator.store';

/** Header button to enable or edit Orchestrator roles for the active session at any time. */
export function OrchestratorButton({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const config = useOrchestratorStore((s) => s.configBySession[session.localId]);
  const setConfig = useOrchestratorStore((s) => s.setConfig);
  const activeCount = config?.enabled ? config.roles.length : 0;

  return (
    <>
      <Button
        variant={activeCount > 0 ? 'secondary' : 'ghost'}
        iconOnly={activeCount === 0}
        aria-label={t('orchestrator.title')}
        title={t('orchestrator.title')}
        onClick={() => setOpen(true)}
      >
        <Workflow size={15} strokeWidth={1.75} aria-hidden="true" />
        {activeCount > 0 && <span>{activeCount}</span>}
      </Button>
      {open && (
        <OrchestratorSetupModal
          cwd={session.cwd}
          initialConfig={config ?? { enabled: true, roles: [] }}
          onConfirm={(next) => {
            void setConfig(session.localId, next);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
