import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { useOverlay } from '../../components/overlay/overlay';
import { PluginsSection } from '../plugins/PluginsSection';
import { AppearanceSection } from '../theme/AppearanceSection';
import { ThemeToggle } from '../theme/ThemeToggle';
import { AgentsSection } from './AgentsSection';
import { GeneralSection } from './GeneralSection';
import { useSettingsStore, type SettingsSection } from './settings.store';
import styles from './SettingsModal.module.css';

const SECTIONS: SettingsSection[] = ['general', 'appearance', 'agents', 'plugins'];

/** Settings as a modal over the window, with a section list on the left. */
export function SettingsModal() {
  const { t } = useTranslation();
  const open = useSettingsStore((s) => s.open);
  const section = useSettingsStore((s) => s.section);
  const select = useSettingsStore((s) => s.select);
  const hide = useSettingsStore((s) => s.hide);
  const dialog = useRef<HTMLDivElement>(null);
  useOverlay(open);

  useEffect(() => {
    if (!open) return;
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, hide]);

  if (!open) return null;
  return (
    <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && hide()}>
      <div
        ref={dialog}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={t('settings.title')}
        tabIndex={-1}
      >
        <nav className={styles.nav} role="tablist" aria-label={t('settings.sections')}>
          <h2 className={styles.navTitle}>{t('settings.title')}</h2>
          {SECTIONS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={section === id}
              onClick={() => select(id)}
            >
              {t(`settings.${id}`)}
            </button>
          ))}
        </nav>
        <div className={styles.pane}>
          <header className={styles.bar}>
            <h3>{t(`settings.${section}`)}</h3>
            <Button iconOnly variant="ghost" aria-label={t('settings.close')} onClick={hide}>
              <X size={14} strokeWidth={2} aria-hidden="true" />
            </Button>
          </header>
          <div className={styles.body} role="tabpanel">
            {section === 'general' && <GeneralSection />}
            {section === 'appearance' && (
              <>
                <div className={styles.row}>
                  <div>
                    <b>{t('theme.label')}</b>
                    <span className={styles.hint}>{t('settings.modeHint')}</span>
                  </div>
                  <ThemeToggle placement="down" />
                </div>
                <AppearanceSection />
              </>
            )}
            {section === 'agents' && <AgentsSection />}
            {section === 'plugins' && <PluginsSection />}
          </div>
        </div>
      </div>
    </div>
  );
}
