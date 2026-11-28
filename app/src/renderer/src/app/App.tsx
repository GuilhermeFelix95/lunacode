import { AppShell } from '../components/layout';
import { EmptyState } from '../features/session/EmptyState';
import { SessionView } from '../features/session/SessionView';
import { StatusInfo } from '../features/session/StatusInfo';
import { useSessionStore } from '../features/session/session.store';
import { useSessionEvents } from '../features/session/use-session-events';
import { NewSession } from '../features/sidebar/NewSession';
import { SessionList } from '../features/sidebar/SessionList';
import { useSessionShortcuts } from '../features/sidebar/use-session-shortcuts';
import { useApplyTheme } from '../features/theme/use-apply-theme';

export function App() {
  useApplyTheme();
  useSessionEvents();
  useSessionShortcuts();
  const active = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));

  return (
    <AppShell
      sidebar={
        <>
          <SessionList />
          <NewSession />
        </>
      }
      statusBar={<StatusInfo />}
      workspace={active ? <SessionView key={active.localId} session={active} /> : <EmptyState />}
    />
  );
}
