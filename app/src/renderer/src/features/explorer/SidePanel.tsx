import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChangesPanel } from '../git/ChangesPanel';
import { GitPanel } from '../git/GitPanel';
import { diffTarget, isDiffTab } from '../git/unified-diff';
import { useSessionStore } from '../session/session.store';
import { emptyTabs } from '../workspace/workspace.logic';
import { useWorkspaceStore } from '../workspace/workspace.store';
import { FileTree } from './FileTree';
import styles from './SidePanel.module.css';

type Tab = 'files' | 'changes' | 'git';
const TABS: Tab[] = ['files', 'changes', 'git'];

/** Right panel of the active session: files, changes and git (branches, worktrees). */
export function SidePanel() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('files');
  const session = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));
  const active = useWorkspaceStore((s) =>
    session ? (s.bySession[session.localId] ?? emptyTabs).active : null,
  );
  const open = useWorkspaceStore((s) => s.open);
  const openDiff = useWorkspaceStore((s) => s.openDiff);
  if (!session) return null;

  return (
    <aside className={styles.root} aria-label={t('explorer.panel')}>
      <div className={styles.seg} role="tablist" aria-label={t('explorer.panel')}>
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {t(`explorer.${id}`)}
          </button>
        ))}
      </div>
      <div className={styles.tree}>
        {tab === 'files' && (
          <FileTree
            key={session.localId}
            root={session.cwd}
            activePath={active}
            onOpen={(path) => void open(session.localId, session.cwd, path)}
          />
        )}
        {tab === 'changes' && (
          <ChangesPanel
            key={session.localId}
            root={session.cwd}
            activePath={active && isDiffTab(active) ? diffTarget(active) : null}
            onOpenDiff={(path) => openDiff(session.localId, path)}
            onGoToGit={() => setTab('git')}
          />
        )}
        {tab === 'git' && <GitPanel key={session.localId} root={session.cwd} />}
      </div>
    </aside>
  );
}
