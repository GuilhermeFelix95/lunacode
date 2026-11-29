import { useEffect, useRef, useState } from 'react';
import type { PluginPanel } from '@luna/shared';
import { useTranslation } from 'react-i18next';
import {
  FileDiff,
  FolderTree,
  GitBranch,
  Globe,
  LayoutTemplate,
  Terminal,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import type { OrchestratorTaskRecord } from '@luna/shared';
import { ChangesPanel } from '../git/ChangesPanel';
import { GitPanel } from '../git/GitPanel';
import { diffTarget, isDiffTab } from '../git/unified-diff';
import { useSessionStore } from '../session/session.store';
import { emptyTabs } from '../workspace/workspace.logic';
import { useWorkspaceStore } from '../workspace/workspace.store';
import { luna } from '../../ipc/luna';
import { BrowserPanel } from '../browser/BrowserPanel';
import { OrchestratorPanel } from '../orchestrator/OrchestratorPanel';
import { useOrchestratorStore } from '../orchestrator/orchestrator.store';
import { artifactUrl } from '../visuals/artifact-url';
import { VisualsPanel } from '../visuals/VisualsPanel';
import { PluginPanelFrame } from '../plugins/PluginPanelFrame';
import { usePluginContributions } from '../plugins/use-plugin-contributions';
import { PanelToggle } from '../layout/PanelToggle';
import { useLayoutStore } from '../layout/layout.store';
import { TerminalPanel } from '../terminal/TerminalPanel';
import { useTerminalStore } from '../terminal/terminal.store';
import { FileTree } from './FileTree';
import styles from './SidePanel.module.css';

const EMPTY_ORCH_TASKS: OrchestratorTaskRecord[] = [];

type Builtin = 'files' | 'changes' | 'git' | 'terminal' | 'browser' | 'visuals' | 'orchestrator';
const TABS: Builtin[] = [
  'files',
  'changes',
  'git',
  'terminal',
  'browser',
  'visuals',
  'orchestrator',
];
const ICONS: Record<Builtin, LucideIcon> = {
  files: FolderTree,
  changes: FileDiff,
  git: GitBranch,
  terminal: Terminal,
  browser: Globe,
  visuals: LayoutTemplate,
  orchestrator: Workflow,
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
  const panelOpen = useLayoutStore((s) => s.panelOpen);
  const openPanel = useLayoutStore((s) => s.openPanel);
  const pendingBrowserUrl = useLayoutStore((s) => s.pendingBrowserUrl);
  const [shown, setShown] = useState<string | null>(null);
  const [browserUrl, setBrowserUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingBrowserUrl) return;
    setBrowserUrl(pendingBrowserUrl.url);
    setTab('browser');
  }, [pendingBrowserUrl]);
  const sessionId = session?.localId;
  const orchTasks = useOrchestratorStore((s) =>
    sessionId ? (s.tasksBySession[sessionId] ?? EMPTY_ORCH_TASKS) : EMPTY_ORCH_TASKS,
  );
  const runningOrchCount = orchTasks.filter((task) => task.status === 'running').length;
  // Auto-open the Orchestrator tab whenever a delegated task starts running for the active session.
  useEffect(
    () =>
      luna.orchestrator.onTaskChanged((task) => {
        if (task.status !== 'running' || task.parentSessionId !== sessionId) return;
        setTab('orchestrator');
        openPanel();
      }),
    [sessionId, openPanel],
  );
  // Auto-open the Browser tab whenever an agent navigates Luna's browser for this project.
  const lastAgentBrowserUrl = useRef<{ cwd?: string; url: string }>({ url: '' });
  const sessionCwd = session?.cwd;
  useEffect(() => {
    lastAgentBrowserUrl.current = { cwd: sessionCwd, url: '' };
    if (!sessionCwd) return;
    return luna.browser.onState((state) => {
      if (state.cwd !== sessionCwd) return;
      if (!state.url || !/^https?:\/\//i.test(state.url)) return;
      if (lastAgentBrowserUrl.current.url === state.url) return;
      lastAgentBrowserUrl.current = { cwd: sessionCwd, url: state.url };
      setTab('browser');
      openPanel();
    });
  }, [sessionCwd, openPanel]);
  // A page an agent just showed opens its tab, even when the panel was closed.
  useEffect(
    () =>
      luna.visuals.onChanged((change) => {
        if (!change.shown || change.sessionId !== sessionId) return;
        setShown(change.shown);
        setTab('visuals');
        openPanel();
      }),
    [sessionId, openPanel],
  );
  // A Claude Artifact an agent publishes opens in the Luna browser. Tool calls already in the
  // chat when the session is shown are skipped, so history never reopens pages.
  const items = session?.items;
  const seen = useRef<{ id?: string; done: Set<string> }>({ done: new Set() });
  useEffect(() => {
    if (!items) return;
    if (seen.current.id !== sessionId) {
      seen.current = {
        id: sessionId,
        done: new Set(items.flatMap((i) => (i.kind === 'tool' ? [i.id] : []))),
      };
      return;
    }
    for (const item of items) {
      if (item.kind !== 'tool' || !item.output || seen.current.done.has(item.id)) continue;
      seen.current.done.add(item.id);
      const url = artifactUrl(item.output);
      if (!url) continue;
      setBrowserUrl(url);
      setTab('browser');
      openPanel();
    }
  }, [items, sessionId, openPanel]);
  const setPanelWidth = useLayoutStore((s) => s.setPanelWidth);
  // The browser/visuals open wide (60%), orchestrator uses 380px for the live stage, others default.
  useEffect(() => {
    setPanelWidth(
      tab === 'browser' || tab === 'visuals'
        ? Math.round(window.innerWidth * 0.6)
        : tab === 'orchestrator'
          ? 380
          : null,
    );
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
            const showOrchBadge =
              id === 'orchestrator' && (runningOrchCount > 0 || orchTasks.length > 0);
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
                {showOrchBadge && (
                  <span
                    className={styles.badge}
                    data-running={runningOrchCount > 0 || undefined}
                    aria-hidden="true"
                  >
                    {runningOrchCount > 0 ? runningOrchCount : orchTasks.length}
                  </span>
                )}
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
            pluginPanel ||
            tab === 'terminal' ||
            tab === 'browser' ||
            tab === 'visuals' ||
            tab === 'orchestrator'
              ? styles.panel
              : styles.tree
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
          {tab === 'browser' && panelOpen && (
            <BrowserPanel key={session.cwd} cwd={session.cwd} openUrl={browserUrl} />
          )}
          {tab === 'visuals' && (
            <VisualsPanel
              key={session.localId}
              sessionId={session.localId}
              shown={shown}
              onOpenInBrowser={(url) => {
                setBrowserUrl(url);
                setTab('browser');
              }}
            />
          )}
          {tab === 'orchestrator' && (
            <OrchestratorPanel
              key={session.localId}
              sessionId={session.localId}
              maestroCliId={session.cliId}
            />
          )}
        </div>
      </aside>
    </>
  );
}
