import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { InstallBox } from './InstallBox';
import { PluginRow } from './PluginRow';
import { usePlugins } from './use-plugins';
import styles from './Plugins.module.css';

/** Settings > Plugins: install by URL on top, one row per installed plugin below. */
export function PluginsSection() {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = usePlugins();
  const failed = isError || (data !== undefined && !data.ok);

  return (
    <section className={styles.section} aria-labelledby="plugins-title">
      <h2 id="plugins-title" className={styles.title}>
        {t('plugins.title')}
      </h2>
      <InstallBox />
      {failed ? (
        <div className={styles.stack}>
          <p className={styles.error} role="alert">
            {t('plugins.errors.folder-unreadable')}
          </p>
          <div className={styles.row}>
            <Button onClick={() => void refetch()}>{t('plugins.retry')}</Button>
          </div>
        </div>
      ) : isPending ? (
        <div className={styles.stack} aria-busy="true" aria-label={t('plugins.loading')}>
          <div className={styles.skeleton} />
          <div className={styles.skeleton} />
        </div>
      ) : data.plugins.length === 0 ? (
        <div className={styles.empty}>
          <b>{t('plugins.emptyTitle')}</b>
          <span className={styles.hint}>{t('plugins.empty')}</span>
        </div>
      ) : (
        <ul className={styles.list}>
          {data.plugins.map((p) => (
            <PluginRow key={p.id} plugin={p} />
          ))}
        </ul>
      )}
    </section>
  );
}
