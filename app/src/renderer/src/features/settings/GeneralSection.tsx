import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { luna } from '../../ipc/luna';
import { LANGUAGES, setLanguage } from '../../i18n';
import styles from './SettingsModal.module.css';

/** Settings > General: interface language, version and the privacy note. */
export function GeneralSection() {
  const { t, i18n } = useTranslation();
  const { data } = useQuery({ queryKey: ['app-info'], queryFn: () => luna.app.getInfo() });

  return (
    <section className={styles.section}>
      <div className={styles.row}>
        <div>
          <b>{t('settings.language')}</b>
          <span className={styles.hint}>{t('settings.languageHint')}</span>
        </div>
        <div className={styles.seg} role="radiogroup" aria-label={t('settings.language')}>
          {LANGUAGES.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={i18n.language === l.id}
              onClick={() => setLanguage(l.id)}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.row}>
        <div>
          <b>{t('settings.version')}</b>
          <span className={styles.hint}>
            {data ? `${data.name} v${data.version} · ${data.platform}` : '…'}
          </span>
        </div>
      </div>
      <div className={styles.row}>
        <div>
          <b>{t('settings.privacy')}</b>
          <span className={styles.hint}>{t('settings.privacyHint')}</span>
        </div>
      </div>
    </section>
  );
}
