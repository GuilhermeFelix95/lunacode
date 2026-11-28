import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { PluginsSection } from '../plugins/PluginsSection';
import { AppearanceSection } from '../theme/AppearanceSection';
import styles from './SettingsView.module.css';

/** The Settings page; `onClose` is only given when it is shown without a session tab. */
export function SettingsView({ onClose }: { onClose?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={styles.root}>
      <div className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}>{t('settings.title')}</h1>
          {onClose && (
            <Button iconOnly variant="ghost" aria-label={t('settings.close')} onClick={onClose}>
              <X size={14} strokeWidth={2} aria-hidden="true" />
            </Button>
          )}
        </header>
        <AppearanceSection />
        <PluginsSection />
      </div>
    </div>
  );
}
