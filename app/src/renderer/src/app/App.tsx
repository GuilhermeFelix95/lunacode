import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/layout';
import { AppInfoBadge } from '../features/app-info/AppInfoBadge';
import { ThemeToggle } from '../features/theme/ThemeToggle';
import { useApplyTheme } from '../features/theme/use-apply-theme';

export function App() {
  const { t } = useTranslation();
  useApplyTheme();

  return (
    <AppShell
      sidebar={<ThemeToggle />}
      statusBar={<AppInfoBadge />}
      workspace={<p>{t('workspace.empty')}</p>}
    />
  );
}
