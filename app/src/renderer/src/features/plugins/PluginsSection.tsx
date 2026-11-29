import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PLUGIN_CATEGORIES, type PluginCategory, type PluginUpdateStatus } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { luna } from '../../ipc/luna';
import { ComputerUseCard } from './ComputerUseCard';
import { InstallBox } from './InstallBox';
import { PluginRow } from './PluginRow';
import { usePlugins } from './use-plugins';
import styles from './Plugins.module.css';

/** Settings > Plugins: install by URL on top, one row per installed plugin below. */
export function PluginsSection() {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = usePlugins();
  const [statuses, setStatuses] = useState<Record<string, PluginUpdateStatus>>({});
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<'ok' | 'error' | null>(null);
  const [filter, setFilter] = useState<PluginCategory | 'other' | null>(null);
  const failed = isError || (data !== undefined && !data.ok);

  async function check(): Promise<void> {
    setChecking(true);
    const result = await luna.plugins.checkUpdates();
    setChecking(false);
    setChecked(result.ok ? 'ok' : 'error');
    if (result.ok) setStatuses(result.statuses);
  }

  const plugins = data?.ok ? data.plugins : [];
  const shown = plugins.filter((p) =>
    filter === null
      ? true
      : filter === 'other'
        ? p.categories.length === 0
        : p.categories.includes(filter),
  );
  const chips = [
    ...PLUGIN_CATEGORIES.filter((c) => plugins.some((p) => p.categories.includes(c))),
    ...(plugins.some((p) => p.categories.length === 0) ? (['other'] as const) : []),
  ];

  const available = Object.values(statuses).filter((s) => s === 'available').length;

  return (
    <section className={styles.section} aria-labelledby="plugins-title">
      <h2 id="plugins-title" className={styles.title}>
        {t('plugins.title')}
      </h2>
      <ComputerUseCard />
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
        <>
          <div className={styles.row}>
            <Button loading={checking} onClick={() => void check()}>
              {t('plugins.checkUpdates')}
            </Button>
            {checked === 'ok' && (
              <span className={styles.hint} role="status">
                {available > 0
                  ? t('plugins.updatesFound', { count: available })
                  : t('plugins.upToDate')}
              </span>
            )}
            {checked === 'error' && (
              <span className={styles.error} role="alert">
                {t('plugins.errors.folder-unreadable')}
              </span>
            )}
          </div>
          {chips.length > 1 && (
            <div className={styles.chips} role="group" aria-label={t('plugins.filter')}>
              {[null, ...chips].map((c) => (
                <button
                  key={c ?? 'all'}
                  type="button"
                  aria-pressed={filter === c}
                  onClick={() => setFilter(c)}
                >
                  {c === null ? t('plugins.categories.all') : t(`plugins.categories.${c}`)}
                </button>
              ))}
            </div>
          )}
          <ul className={styles.list}>
            {shown.map((p) => (
              <PluginRow
                key={p.id}
                plugin={p}
                update={statuses[p.id]}
                onUpdated={(id) => setStatuses((s) => ({ ...s, [id]: 'current' }))}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
