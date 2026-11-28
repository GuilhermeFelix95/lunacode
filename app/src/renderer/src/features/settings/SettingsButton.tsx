import { useTranslation } from 'react-i18next';
import { Settings } from 'lucide-react';
import { useLayoutStore } from '../layout/layout.store';
import { useSessionStore } from '../session/session.store';
import { useWorkspaceStore } from '../workspace/workspace.store';
import { useSettingsStore } from './settings.store';
import styles from './SettingsButton.module.css';

/** Opens Settings as a tab of the active session, or on its own when there is none. */
export function SettingsButton() {
  const { t } = useTranslation();
  const activeId = useSessionStore((s) => s.activeId);
  const openSettings = useWorkspaceStore((s) => s.openSettings);
  const collapsed = useLayoutStore((s) => !s.sidebarOpen);
  const showStandalone = useSettingsStore((s) => s.showStandalone);

  return (
    <button
      type="button"
      className={styles.button}
      aria-label={t('settings.title')}
      data-collapsed={collapsed || undefined}
      title={collapsed ? t('settings.title') : undefined}
      onClick={() => (activeId ? openSettings(activeId) : showStandalone())}
    >
      <Settings size={15} strokeWidth={1.75} aria-hidden="true" />
      {!collapsed && <span>{t('settings.title')}</span>}
    </button>
  );
}
