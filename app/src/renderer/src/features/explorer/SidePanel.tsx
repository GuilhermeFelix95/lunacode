import { useEffect, useState } from 'react';
import type { PluginPanel } from '@luna/shared';
import { useTranslation } from 'react-i18next';
import { FileDiff, FolderTree, GitBranch, Globe, Terminal, type LucideIcon } from 'lucide-react';
import { ChangesPanel } from '../git/ChangesPanel';
import { GitPanel } from '../git/GitPanel';
import { diffTarget, isDiffTab } from '../git/unified-diff';
import { useSessionStore } from '../session/session.store';
import { emptyTabs } from '../workspace/workspace.logic';
import { useWorkspaceStore } from '../workspace/workspace.store';
import { BrowserPanel } from '../browser/BrowserPanel';
import { PluginPanelFrame } from '../plugins/PluginPanelFrame';
import { usePluginContributions } from '../plugins/use-plugin-contributions';
import { PanelToggle } from '../layout/PanelToggle';
import { useLayoutStore } from '../layout/layout.store';
import { TerminalPanel } from '../terminal/TerminalPanel';
import { useTerminalStore } from '../terminal/terminal.store';
import { FileTree } from './FileTree';
import styles from './SidePanel.module.css';

type Builtin = 'files' | 'changes' | 'git' | 'terminal' | 'browser';
const TABS: Builtin[] = ['files', 'changes', 'git', 'terminal', 'browser'];
const ICONS: Record<Builtin, LucideIcon> = {
  files: FolderTree,
  changes: FileDiff,
  git: GitBranch,
  terminal: Terminal,
  browser: Globe,
};
const panelKey = (p: PluginPanel): string => `plugin:${p.pluginId}:${p.id}`;

/** Right panel of the active session: files, changes and git (branches, worktrees). */
export function SidePanel() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<string>('files');
  const panels = usePluginContributions().data?.panels ?? [];
  const pluginPanel = panels.find((p) => panelKey(p) === tab);
  const session = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));
  const active = useWorkspaceStore((s) =>
    session ? (s.bySession[session.localId] ?? emptyTabs).active : null,
  );
  const reveal = useLayoutStore((s) => s.reveal);
  useEffect(() => {
    if (reveal) setTab('files');
  }, [reveal]);
  const focusRequest = useTerminalStore((s) => s.focusRequest);
  useEffect(() => {
    if (focusRequest) setTab('terminal');
  }, [focusRequest]);
  const setPanelWidth = useLayoutStore((s) => s.setPanelWidth);
  // The browser opens wide (60% of the window); every other tab uses the default width.
  useEffect(() => {
    setPanelWidth(tab === 'browser' ? Math.round(window.innerWidth * 0.6) : null);
  }, [tab, setPanelWidth]);
  const open = useWorkspaceStore((s) => s.open);
  const openDiff = useWorkspaceStore((s) => s.openDiff);
  if (!session) return null;

  return (
    <>
      <div className={styles.toggle}>
        <PanelToggle side="right" />
      </div>
      <aside className={styles.root} aria-label={t('explorer.panel')}>
        <div className={styles.seg} role="tablist" aria-label={t('explorer.panel')}>
          {TABS.map((id) => {
            const Icon = ICONS[id];
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                aria-label={t(`explorer.${id}`)}
                title={t(`explorer.${id}`)}
                onClick={() => setTab(id)}
              >
                <Icon size={15} aria-hidden="true" />
              </button>
            );
          })}
          {panels.map((p) => (
            <button
              key={panelKey(p)}
              type="button"
              role="tab"
              aria-selected={tab === panelKey(p)}
              onClick={() => setTab(panelKey(p))}
            >
              {p.title}
            </button>
          ))}
        </div>
        <div
          className={
            pluginPanel || tab === 'terminal' || tab === 'browser' ? styles.panel : styles.tree
          }
        >
          {tab === 'files' && (
            <FileTree
              key={session.localId}
              root={session.cwd}
              activePath={active}
              reveal={reveal}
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
          {pluginPanel && <PluginPanelFrame key={panelKey(pluginPanel)} panel={pluginPanel} />}
          {tab === 'git' && <GitPanel key={session.localId} root={session.cwd} />}
          {tab === 'terminal' && <TerminalPanel key={session.cwd} cwd={session.cwd} />}
          {tab === 'browser' && <BrowserPanel key={session.cwd} cwd={session.cwd} />}
        </div>
      </aside>
    </>
  );
}
