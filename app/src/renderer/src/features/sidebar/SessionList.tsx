import { useTranslation } from 'react-i18next';
import { StateDot, type SessionStatus } from '../../components/StateDot/StateDot';
import { useLayoutStore } from '../layout/layout.store';
import { deriveSessionStatus, projectName } from '../session/session-state';
import { useSessionStore, type SessionEntry } from '../session/session.store';
import styles from './SessionList.module.css';

const PRIORITY: SessionStatus[] = ['needs-you', 'working', 'failed', 'idle'];

/** The most urgent status among the sessions of a project. */
function projectStatus(list: SessionEntry[]): SessionStatus {
  const all = list.map(deriveSessionStatus);
  return PRIORITY.find((status) => all.includes(status)) ?? 'idle';
}

/** One row per project; its agent sessions are the tabs in the header. */
export function SessionList() {
  const { t } = useTranslation();
  const sessions = useSessionStore((s) => s.sessions);
  const activeId = useSessionStore((s) => s.activeId);
  const select = useSessionStore((s) => s.select);
  const collapsed = useLayoutStore((s) => !s.sidebarOpen);

  const groups = new Map<string, SessionEntry[]>();
  for (const session of Object.values(sessions)) {
    const list = groups.get(session.cwd) ?? [];
    list.push(session);
    groups.set(session.cwd, list);
  }

  return (
    <nav className={styles.nav}>
      <ul className={styles.list}>
        {[...groups].map(([cwd, list]) => {
          const status = projectStatus(list);
          const selected = list.some((s) => s.localId === activeId);
          const target = list.find((s) => s.localId === activeId) ?? list[0];
          const word = status === 'idle' ? '' : t(`session.state.${status}`);
          return (
            <li key={cwd}>
              <button
                type="button"
                className={styles.row}
                title={collapsed ? `${projectName(cwd)} · ${cwd}` : cwd}
                aria-label={collapsed ? projectName(cwd) : undefined}
                data-status={collapsed ? status : undefined}
                aria-current={selected ? 'true' : undefined}
                onClick={() => target && select(target.localId)}
              >
                {collapsed ? (
                  <span className={styles.initials} aria-hidden="true">
                    {projectName(cwd).slice(0, 2).toUpperCase()}
                  </span>
                ) : (
                  <>
                    <StateDot status={status} />
                    <span className={styles.title}>{projectName(cwd)}</span>
                    <span className={styles.word}>{word}</span>
                    {list.length > 1 && <span className={styles.count}>{list.length}</span>}
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
