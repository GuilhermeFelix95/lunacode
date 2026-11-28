import { useTranslation } from 'react-i18next';
import { Settings } from 'lucide-react';
import { useLayoutStore } from '../layout/layout.store';
import { useSettingsStore } from './settings.store';
import styles from './SettingsButton.module.css';

/** Opens the Settings modal. */
export function SettingsButton() {
  const { t } = useTranslation();
  const collapsed = useLayoutStore((s) => !s.sidebarOpen);
  const show = useSettingsStore((s) => s.show);

  return (
    <button
      type="button"
      className={styles.button}
      aria-label={t('settings.title')}
      data-collapsed={collapsed || undefined}
      title={collapsed ? t('settings.title') : undefined}
      onClick={() => show()}
    >
      <Settings size={15} strokeWidth={1.75} aria-hidden="true" />
      {!collapsed && <span>{t('settings.title')}</span>}
    </button>
  );
}
