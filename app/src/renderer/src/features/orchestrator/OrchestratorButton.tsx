import { useTranslation } from 'react-i18next';
import { Workflow } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { useSessionStore, type SessionEntry } from '../session/session.store';
import { buildOrchestratorInterviewPrompt, useOrchestratorStore } from './orchestrator.store';

/** Header button: starts (or reconfigures) the Orchestrator interview directly in the chat. */
export function OrchestratorButton({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const send = useSessionStore((s) => s.send);
  const enqueue = useSessionStore((s) => s.enqueue);
  const config = useOrchestratorStore((s) => s.configBySession[session.localId]);
  const setConfig = useOrchestratorStore((s) => s.setConfig);
  const activeCount = config?.enabled ? config.roles.length : 0;

  const trigger = () => {
    const label = activeCount > 0 ? t('orchestrator.reconfigure') : t('orchestrator.startPrompt');
    const outgoing = buildOrchestratorInterviewPrompt();
    void setConfig(session.localId, { enabled: true, roles: config?.roles ?? [] }).then(() => {
      if (session.busy) enqueue(session.localId, label, outgoing);
      else void send(session.localId, label, outgoing);
    });
  };

  return (
    <Button
      variant={activeCount > 0 ? 'secondary' : 'ghost'}
      iconOnly={activeCount === 0}
      aria-label={t('orchestrator.title')}
      title={t('orchestrator.title')}
      disabled={session.restoring}
      onClick={trigger}
    >
      <Workflow size={15} strokeWidth={1.75} aria-hidden="true" />
      {activeCount > 0 && <span>{activeCount}</span>}
    </Button>
  );
}
