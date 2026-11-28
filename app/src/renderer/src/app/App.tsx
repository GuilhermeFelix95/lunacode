import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/layout';
import { luna } from '../ipc/luna';
import { useClis } from '../features/cli/use-clis';
import { Onboarding } from '../features/onboarding/Onboarding';
import { RestoringView } from '../features/onboarding/RestoringView';
import { EmptyState } from '../features/session/EmptyState';
import { SettingsButton } from '../features/settings/SettingsButton';
import { SettingsView } from '../features/settings/SettingsView';
import { useSettingsStore } from '../features/settings/settings.store';
import { SidePanel } from '../features/explorer/SidePanel';
import { StatusInfo } from '../features/session/StatusInfo';
import { useSessionStore } from '../features/session/session.store';
import { useSessionEvents } from '../features/session/use-session-events';
import { NewSession } from '../features/sidebar/NewSession';
import { SessionList } from '../features/sidebar/SessionList';
import { useSessionShortcuts } from '../features/sidebar/use-session-shortcuts';
import { WorkspaceArea } from '../features/workspace/WorkspaceArea';
import { useApplyTheme } from '../features/theme/use-apply-theme';
import { useTitleBarColors } from '../features/theme/use-title-bar-colors';
import { useApplyPluginTheme } from '../features/theme/use-apply-plugin-theme';
import { useCommandShortcuts } from '../features/commands/use-command-shortcuts';
import { useLayoutStore } from '../features/layout/layout.store';
import { PanelToggle } from '../features/layout/PanelToggle';
import { CommandPalette } from '../features/commands/CommandPalette';

let initialization: Promise<void> | undefined;

export function App() {
  const { t } = useTranslation();
  useApplyTheme();
  useApplyPluginTheme();
  useTitleBarColors();
  useCommandShortcuts();
  useSessionEvents();
  useSessionShortcuts();
  const initialized = useSessionStore((s) => s.initialized);
  const sessions = useSessionStore((s) => s.sessions);
  const [initialRestoreVisible, setInitialRestoreVisible] = useState(true);
  const restoring = Object.values(sessions).some((session) => session.restoring);
  const onboardingComplete = useSessionStore((s) => s.onboardingComplete);
  const initializationError = useSessionStore((s) => s.initializationError);
  const persistenceError = useSessionStore((s) => s.persistenceError);
  const retryPersistence = useSessionStore((s) => s.retryPersistence);
  const finishOnboarding = useSessionStore((s) => s.finishOnboarding);
  const clis = useClis();
  useEffect(() => {
    initialization ??= useSessionStore.getState().initialize();
  }, []);
  useEffect(() => {
    if (initialized && !restoring) setInitialRestoreVisible(false);
  }, [initialized, restoring]);
  const active = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));
  const standalone = useSettingsStore((s) => s.standalone);
  const hideStandalone = useSettingsStore((s) => s.hideStandalone);
  const sidebarOpen = useLayoutStore((s) => s.sidebarOpen);
  const panelOpen = useLayoutStore((s) => s.panelOpen);

  if (initializationError)
    return (
      <div role="alert">
        <p>{t('onboarding.loadError')}</p>
        <button onClick={() => void useSessionStore.getState().initialize()}>
          {t('onboarding.retry')}
        </button>
      </div>
    );
  if (!initialized || clis.isPending) return <p role="status">{t('status.loading')}</p>;
  if (!onboardingComplete)
    return (
      <Onboarding
        clis={clis.data ?? []}
        onPickFolder={luna.dialog.pickFolder}
        onComplete={finishOnboarding}
        onRefresh={() => void clis.refetch()}
      />
    );

  return (
    <>
      {persistenceError && (
        <div role="alert">
          {t('onboarding.saveError')}{' '}
          <button onClick={retryPersistence}>{t('onboarding.retry')}</button>
        </div>
      )}
      <CommandPalette />
      <AppShell
        sidebar={
          <>
            <NewSession />
            <SessionList />
            <SettingsButton />
          </>
        }
        sidebarOpen={sidebarOpen}
        panelOpen={panelOpen && !!active}
        panel={<SidePanel />}
        statusBar={<StatusInfo />}
        workspace={
          initialRestoreVisible && restoring ? (
            <RestoringView sessions={Object.values(sessions)} />
          ) : active ? (
            <WorkspaceArea key={active.localId} session={active} />
          ) : (
            <>
              <div style={{ padding: '6px var(--space-2)' }}>
                <PanelToggle side="left" />
              </div>
              {standalone ? <SettingsView onClose={hideStandalone} /> : <EmptyState />}
            </>
          )
        }
      />
    </>
  );
}
