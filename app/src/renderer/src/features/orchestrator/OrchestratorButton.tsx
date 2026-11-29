import { useTranslation } from 'react-i18next';
import { Workflow } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { useSessionStore, type SessionEntry } from '../session/session.store';
import { useOrchestratorStore } from './orchestrator.store';

/** Header button: opens a new Orchestrator draft chat where the user picks CLI, model and effort before starting the interview. */
export function OrchestratorButton({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const start = useSessionStore((s) => s.start);
  const config = useOrchestratorStore((s) => s.configBySession[session.localId]);
  const setConfig = useOrchestratorStore((s) => s.setConfig);
  const markDraftInterview = useOrchestratorStore((s) => s.markDraftInterview);
  const activeCount = config?.enabled ? config.roles.length : 0;

  const openDraft = () => {
    void start(session.cliId, session.cwd, session.permissionMode ?? undefined).then(() => {
      const newId = useSessionStore.getState().activeId;
      if (!newId) return;
      markDraftInterview(newId, true);
      void setConfig(newId, { enabled: true, roles: [] });
    });
  };

  return (
    <Button
      variant={activeCount > 0 ? 'secondary' : 'ghost'}
      iconOnly={activeCount === 0}
      aria-label={t('orchestrator.title')}
      title={t('orchestrator.title')}
      disabled={session.restoring}
      onClick={openDraft}
    >
      <Workflow size={15} strokeWidth={1.75} aria-hidden="true" />
      {activeCount > 0 && <span>{activeCount}</span>}
    </Button>
  );
}
