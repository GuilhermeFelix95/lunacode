import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { StateDot } from '../../components/StateDot/StateDot';
import { deriveSessionStatus, projectName, sessionTitle } from '../session/session-state';
import { useSessionStore, type SessionEntry } from '../session/session.store';
import styles from './SessionList.module.css';

function SessionRow({ session, selected }: { session: SessionEntry; selected: boolean }) {
  const { t } = useTranslation();
  const select = useSessionStore((s) => s.select);
  const close = useSessionStore((s) => s.close);
  const status = deriveSessionStatus(session);
  const title = sessionTitle(session.items) || t('session.untitled');
  const word = status === 'idle' ? '' : t(`session.state.${status}`);

  return (
    <li className={styles.item}>
      <button
        type="button"
        className={styles.row}
        aria-current={selected ? 'true' : undefined}
        onClick={() => select(session.localId)}
      >
        <StateDot status={status} />
        <span className={styles.title}>{title}</span>
        <span className={styles.word}>{word}</span>
      </button>
      <button
        type="button"
        className={styles.close}
        aria-label={t('session.closeSession')}
        title={t('session.closeSession')}
        onClick={() => void close(session.localId)}
      >
        <X size={14} strokeWidth={2} aria-hidden="true" />
      </button>
    </li>
  );
}

export function SessionList() {
  const sessions = useSessionStore((s) => s.sessions);
  const activeId = useSessionStore((s) => s.activeId);

  const groups = new Map<string, SessionEntry[]>();
  for (const session of Object.values(sessions)) {
    const list = groups.get(session.cwd) ?? [];
    list.push(session);
    groups.set(session.cwd, list);
  }

  return (
    <nav className={styles.nav}>
      {[...groups].map(([cwd, list]) => (
        <section key={cwd} className={styles.group}>
          <h2 className={styles.heading} title={cwd}>
            {projectName(cwd)}
            <span className={styles.count}>{list.length}</span>
          </h2>
          <ul className={styles.list}>
            {list.map((session) => (
              <SessionRow
                key={session.localId}
                session={session}
                selected={session.localId === activeId}
              />
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}
