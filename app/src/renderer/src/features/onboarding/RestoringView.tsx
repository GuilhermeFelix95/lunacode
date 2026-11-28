import { useTranslation } from 'react-i18next';
import { StateDot } from '../../components/StateDot/StateDot';
import { useClis } from '../cli/use-clis';
import type { SessionEntry } from '../session/session.store';
import { projectName } from '../session/session-state';
import styles from './RestoringView.module.css';

interface RestoringViewProps {
  sessions: SessionEntry[];
}

export function RestoringView({ sessions }: RestoringViewProps) {
  const { t } = useTranslation();
  const { data: clis } = useClis();
  const ready = sessions.filter((session) => !session.restoring && !session.restoreError).length;

  return (
    <main className={styles.root}>
      <section className={styles.panel} aria-labelledby="restoring-title">
        <header className={styles.header}>
          <h1 id="restoring-title" className={styles.title}>
            {t('onboarding.restoreTitle')}
          </h1>
          <p className={styles.description}>{t('onboarding.restoreBody')}</p>
        </header>
        <div className={styles.summary} aria-live="polite">
          {t('onboarding.restoreCount', { ready, total: sessions.length })}
        </div>
        <ul className={styles.list}>
          {sessions.map((session) => {
            const state = session.restoreError
              ? 'error'
              : session.restoring
                ? 'restoring'
                : 'ready';
            const label =
              state === 'error'
                ? t('onboarding.restoreError')
                : state === 'restoring'
                  ? t('onboarding.restoring')
                  : t('onboarding.restoreReady');
            return (
              <li key={session.localId} className={styles.row}>
                <div className={styles.details}>
                  <span className={styles.project} title={session.cwd}>
                    {projectName(session.cwd)}
                  </span>
                  <span className={styles.cli}>
                    {clis?.find((cli) => cli.id === session.cliId)?.displayName ?? session.cliId}
                  </span>
                </div>
                <span className={styles.status}>
                  <StateDot
                    status={
                      state === 'error' ? 'failed' : state === 'restoring' ? 'working' : 'idle'
                    }
                  />
                  {label}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
