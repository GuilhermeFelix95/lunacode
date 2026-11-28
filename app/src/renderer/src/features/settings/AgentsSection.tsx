import { useTranslation } from 'react-i18next';
import { useClis } from '../cli/use-clis';
import styles from './SettingsModal.module.css';

/** Settings > Agents: which CLIs Luna found on the PATH. Login belongs to each CLI. */
export function AgentsSection() {
  const { t } = useTranslation();
  const { data = [] } = useClis();

  return (
    <section className={styles.section}>
      <p className={styles.hint}>{t('settings.agentsHint')}</p>
      {data.map((cli) => {
        const d = cli.detection;
        const found = d.status === 'installed';
        const detail = !found
          ? t('onboarding.unavailable')
          : d.auth === 'unknown'
            ? t('onboarding.loginUnknown')
            : null;
        return (
          <div key={cli.id} className={styles.card}>
            <div>
              <b>{cli.displayName}</b>
              <span className={styles.hint}>
                {[found ? d.version : null, detail].filter(Boolean).join(' · ') ||
                  t('settings.detected')}
              </span>
            </div>
            <span className={found ? styles.ok : styles.warn}>
              {found ? t('settings.available') : t('settings.unavailable')}
            </span>
          </div>
        );
      })}
    </section>
  );
}
