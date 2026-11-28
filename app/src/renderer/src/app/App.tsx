import { AppShell } from '../components/layout';
import { EmptyState } from '../features/session/EmptyState';
import { SettingsButton } from '../features/settings/SettingsButton';
import { SettingsView } from '../features/settings/SettingsView';
import { useSettingsStore } from '../features/settings/settings.store';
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
import { useApplyPluginTheme } from '../features/theme/use-apply-plugin-theme';
import { useCommandShortcuts } from '../features/commands/use-command-shortcuts';
import { useLayoutStore } from '../features/layout/layout.store';
import { CommandPalette } from '../features/commands/CommandPalette';

export function App() {
  useApplyTheme();
  useApplyPluginTheme();
  useCommandShortcuts();
  useSessionEvents();
  useSessionShortcuts();
  useAutoStart();
  const active = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));
  const standalone = useSettingsStore((s) => s.standalone);
  const hideStandalone = useSettingsStore((s) => s.hideStandalone);
  const sidebarOpen = useLayoutStore((s) => s.sidebarOpen);

  return (
    <>
      <CommandPalette />
      <AppShell
        sidebar={
          <>
            <SessionList />
            <NewSession />
            <SettingsButton />
          </>
        }
        sidebarOpen={sidebarOpen}
        panel={<SidePanel />}
        statusBar={<StatusInfo />}
        workspace={
          active ? (
            <WorkspaceArea key={active.localId} session={active} />
          ) : standalone ? (
            <SettingsView onClose={hideStandalone} />
          ) : (
            <EmptyState />
          )
        }
      />
    </>
  );
}
