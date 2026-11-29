import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import lunaIcon from '../../assets/luna-mascot.png';
import { AgentIcon } from '../../components/AgentIcon/AgentIcon';
import { useClis } from '../cli/use-clis';
import { useOrchestratorStore } from '../orchestrator/orchestrator.store';
import { deriveSessionStatus } from './session-state';
import { useSessionStore } from './session.store';
import styles from './AgentTabs.module.css';

/** The agent sessions of the active project as tabs; the "+" button is rendered by the caller. */
export function AgentTabs({ cwd }: { cwd: string }) {
  const { t } = useTranslation();
  const { data } = useClis();
  const sessions = useSessionStore((s) => s.sessions);
  const activeId = useSessionStore((s) => s.activeId);
  const select = useSessionStore((s) => s.select);
  const close = useSessionStore((s) => s.close);
  const orchConfigs = useOrchestratorStore((s) => s.configBySession);
  const siblings = Object.values(sessions).filter((s) => s.cwd === cwd);

  return (
    <div
      className={styles.tabs}
      role="tablist"
      onWheel={(e) => {
        if (e.currentTarget.scrollWidth <= e.currentTarget.clientWidth) return;
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta !== 0) {
          e.preventDefault();
          e.currentTarget.scrollLeft += delta;
        }
      }}
    >
      {siblings.map((session) => {
        const isOrch = !!orchConfigs[session.localId]?.enabled;
        const name = isOrch
          ? t('orchestrator.title')
          : (data?.find((c) => c.id === session.cliId)?.displayName ?? session.cliId);
        return (
          <div
            key={session.localId}
            className={styles.tab}
            data-on={session.localId === activeId || undefined}
          >
            <button
              type="button"
              role="tab"
              aria-selected={session.localId === activeId}
              className={styles.main}
              onClick={() => select(session.localId)}
            >
              <span
                className={styles.icon}
                data-status={deriveSessionStatus(session)}
                aria-hidden="true"
              >
                {isOrch ? (
                  <img src={lunaIcon} alt="" className={styles.lunaIcon} />
                ) : (
                  <AgentIcon cliId={session.cliId} size={14} />
                )}
              </span>
              <span className={styles.label}>{name}</span>
            </button>
            <button
              type="button"
              className={styles.close}
              aria-label={t('session.closeSession')}
              title={t('session.closeSession')}
              onClick={() => void close(session.localId)}
            >
              <X size={13} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
