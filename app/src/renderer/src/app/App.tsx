import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/layout';
import { AppInfoBadge } from '../features/app-info/AppInfoBadge';
import { CliList } from '../features/cli/CliList';
import { SessionView } from '../features/session/SessionView';
import { useSessionStore } from '../features/session/session.store';
import { useSessionEvents } from '../features/session/use-session-events';
import { ThemeToggle } from '../features/theme/ThemeToggle';
import { useApplyTheme } from '../features/theme/use-apply-theme';

export function App() {
  const { t } = useTranslation();
  useApplyTheme();
  useSessionEvents();
  const active = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));

  return (
    <AppShell
      sidebar={
        <>
          <CliList />
          <ThemeToggle />
        </>
      }
      statusBar={<AppInfoBadge />}
      workspace={active ? <SessionView session={active} /> : <p>{t('workspace.empty')}</p>}
    />
  );
}
