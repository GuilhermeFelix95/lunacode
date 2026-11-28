import { useTranslation } from 'react-i18next';
import { useSessionStore } from '../session/session.store';
import { emptyTabs } from '../workspace/workspace.logic';
import { useWorkspaceStore } from '../workspace/workspace.store';
import { FileTree } from './FileTree';
import styles from './SidePanel.module.css';

/** Right panel of the active session. Files today; Changes and Git arrive with screen 4. */
export function SidePanel() {
  const { t } = useTranslation();
  const session = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));
  const active = useWorkspaceStore((s) =>
    session ? (s.bySession[session.localId] ?? emptyTabs).active : null,
  );
  const open = useWorkspaceStore((s) => s.open);
  if (!session) return null;

  return (
    <aside className={styles.root} aria-label={t('explorer.panel')}>
      <div className={styles.seg} role="tablist" aria-label={t('explorer.panel')}>
        <button type="button" role="tab" aria-selected="true">
          {t('explorer.files')}
        </button>
        <button type="button" role="tab" aria-selected="false" disabled title={t('explorer.soon')}>
          {t('explorer.changes')}
        </button>
        <button type="button" role="tab" aria-selected="false" disabled title={t('explorer.soon')}>
          {t('explorer.git')}
        </button>
      </div>
      <div className={styles.tree}>
        <FileTree
          key={session.localId}
          root={session.cwd}
          activePath={active}
          onOpen={(path) => void open(session.localId, session.cwd, path)}
        />
      </div>
    </aside>
  );
}
