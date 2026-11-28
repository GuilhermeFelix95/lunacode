import { AppShell } from '../components/layout';
import { EmptyState } from '../features/session/EmptyState';
import { SidePanel } from '../features/explorer/SidePanel';
import { StatusInfo } from '../features/session/StatusInfo';
import { useSessionStore } from '../features/session/session.store';
import { useSessionEvents } from '../features/session/use-session-events';
import { NewSession } from '../features/sidebar/NewSession';
import { useAutoStart } from '../features/sidebar/use-auto-start';
import { SessionList } from '../features/sidebar/SessionList';
import { useSessionShortcuts } from '../features/sidebar/use-session-shortcuts';
import { WorkspaceArea } from '../features/workspace/WorkspaceArea';
import { useApplyTheme } from '../features/theme/use-apply-theme';

export function App() {
  useApplyTheme();
  useSessionEvents();
  useSessionShortcuts();
  useAutoStart();
  const active = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));

  return (
    <AppShell
      sidebar={
        <>
          <SessionList />
          <NewSession />
        </>
      }
      panel={<SidePanel />}
      statusBar={<StatusInfo />}
      workspace={active ? <WorkspaceArea key={active.localId} session={active} /> : <EmptyState />}
    />
  );
}
