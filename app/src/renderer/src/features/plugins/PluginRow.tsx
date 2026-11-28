import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PluginErrorCode, PluginInfo, PluginUpdateStatus } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { Switch } from '../../components/Switch/Switch';
import { luna } from '../../ipc/luna';
import { useRefreshPlugins } from './use-plugins';
import styles from './Plugins.module.css';

type Busy = 'toggle' | 'update' | 'uninstall' | null;

/** One installed plugin: state, switch, update and uninstall. */
export function PluginRow({
  plugin,
  update,
  onUpdated,
}: {
  plugin: PluginInfo;
  update?: PluginUpdateStatus;
  onUpdated?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const refresh = useRefreshPlugins();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<PluginErrorCode | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleteData, setDeleteData] = useState(false);
  const on = plugin.state === 'enabled' || plugin.state === 'failed';

  async function run(
    kind: Exclude<Busy, null>,
    action: () => Promise<{ ok: true } | { ok: false; code: PluginErrorCode }>,
  ): Promise<void> {
    setBusy(kind);
    setError(null);
    const result = await action();
    if (!result.ok) setError(result.code);
    else if (kind === 'update') onUpdated?.(plugin.id);
    await refresh();
    setBusy(null);
    setConfirming(false);
  }

  return (
    <li className={styles.item}>
      <div className={styles.plugin}>
        <div className={styles.text}>
          <span className={styles.name} title={plugin.name}>
            {plugin.name}
          </span>
          <span className={styles.meta} title={plugin.repo}>
            {plugin.repo} · v{plugin.version} · {plugin.commit}
          </span>
        </div>
        {update === 'available' && (
          <span className={styles.badge}>{t('plugins.updateAvailable')}</span>
        )}
        <span className={styles.pill} data-state={plugin.state}>
          <i aria-hidden="true" />
          {t(`plugins.state.${plugin.state}`)}
        </span>
        {busy === 'update' ? (
          <span className={styles.progress} role="status">
            <span className={styles.spinner} aria-hidden="true" />
            {t('plugins.updating')}
          </span>
        ) : (
          <>
            <Switch
              checked={on}
              label={t('plugins.toggle', { name: plugin.name })}
              disabled={busy !== null || confirming || plugin.state === 'needs-newer-luna'}
              onChange={(next) =>
                void run('toggle', () => luna.plugins.setEnabled(plugin.id, next))
              }
            />
            <div className={styles.actions}>
              <Button
                disabled={busy !== null || confirming}
                onClick={() => void run('update', () => luna.plugins.update(plugin.id))}
              >
                {t('plugins.update')}
              </Button>
              <Button disabled={busy !== null || confirming} onClick={() => setConfirming(true)}>
                {t('plugins.uninstall')}
              </Button>
            </div>
          </>
        )}
      </div>
      {plugin.state === 'needs-newer-luna' && (
        <span className={styles.hint}>
          {t('plugins.needsNewer', { version: plugin.minLunaVersion })}
        </span>
      )}
      {update === 'unknown' && <span className={styles.hint}>{t('plugins.updateUnknown')}</span>}
      {plugin.state === 'failed' && <span className={styles.hint}>{t('plugins.failedHint')}</span>}
      {error && (
        <p className={styles.error} role="alert">
          {t(`plugins.errors.${error}`)}
        </p>
      )}
      {confirming && (
        <div className={styles.confirm} role="alertdialog" aria-labelledby={`un-${plugin.id}`}>
          <b id={`un-${plugin.id}`}>{t('plugins.uninstallTitle', { name: plugin.name })}</b>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={deleteData}
              onChange={(e) => setDeleteData(e.target.checked)}
            />
            {t('plugins.deleteData')}
          </label>
          <div className={styles.row}>
            <Button onClick={() => setConfirming(false)}>{t('plugins.keep')}</Button>
            <Button
              variant="primary"
              loading={busy === 'uninstall'}
              onClick={() =>
                void run('uninstall', () => luna.plugins.uninstall(plugin.id, deleteData))
              }
            >
              {t('plugins.uninstall')}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
