import { useQuery } from '@tanstack/react-query';
import { Bell, Download, ExternalLink, RefreshCw, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { luna } from '../../ipc/luna';
import { LANGUAGES, setLanguage } from '../../i18n';
import { useNotificationsStore } from '../notifications/notifications.store';
import { useUpdaterState, useUpdaterStore } from './use-updater';
import styles from './SettingsModal.module.css';

/** Settings > General: interface language, version, explicit update checker, and privacy note. */
export function GeneralSection() {
  const { t, i18n } = useTranslation();
  const { data } = useQuery({ queryKey: ['app-info'], queryFn: () => luna.app.getInfo() });
  const update = useUpdaterState();
  const check = useUpdaterStore((s) => s.check);
  const download = useUpdaterStore((s) => s.download);
  const install = useUpdaterStore((s) => s.install);
  const openRelease = useUpdaterStore((s) => s.openRelease);
  const soundEnabled = useNotificationsStore((s) => s.soundEnabled);
  const desktopEnabled = useNotificationsStore((s) => s.desktopEnabled);
  const setSoundEnabled = useNotificationsStore((s) => s.setSoundEnabled);
  const setDesktopEnabled = useNotificationsStore((s) => s.setDesktopEnabled);
  const notify = useNotificationsStore((s) => s.notify);

  const statusText = (() => {
    if (!update) return null;
    switch (update.status) {
      case 'checking':
        return t('updater.checking');
      case 'available':
        return t('updater.available', { version: update.latestVersion ?? '' });
      case 'downloading':
        return t('updater.downloading', { percent: update.progress ?? 0 });
      case 'downloaded':
        return t('updater.downloaded', { version: update.latestVersion ?? '' });
      case 'up-to-date':
        return t('updater.upToDate');
      case 'error':
        return t('updater.error', { message: update.error ?? '' });
      default:
        return null;
    }
  })();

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
          {statusText && (
            <span className={styles.hint} role="status">
              {statusText}
            </span>
          )}
        </div>
        <div className={styles.actions}>
          {update?.status === 'downloaded' && update.canAutoInstall ? (
            <Button variant="primary" onClick={() => void install()}>
              <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
              {t('updater.install')}
            </Button>
          ) : update?.status === 'available' ? (
            <>
              {update.canAutoInstall ? (
                <Button variant="primary" onClick={() => void download()}>
                  <Download size={13} strokeWidth={2} aria-hidden="true" />
                  {t('updater.download')}
                </Button>
              ) : (
                <Button variant="primary" onClick={() => void openRelease()}>
                  <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
                  {t('updater.openRelease')}
                </Button>
              )}
              <Button variant="ghost" onClick={() => void openRelease()}>
                {t('updater.notes')}
              </Button>
            </>
          ) : (
            <Button
              disabled={update?.status === 'checking' || update?.status === 'downloading'}
              onClick={() => void check()}
            >
              <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
              {update?.status === 'checking' ? t('updater.checking') : t('updater.check')}
            </Button>
          )}
        </div>
      </div>
      <div className={styles.row}>
        <div>
          <b>{t('notifications.sound')}</b>
          <span className={styles.hint}>{t('notifications.soundHint')}</span>
        </div>
        <div className={styles.seg} role="radiogroup" aria-label={t('notifications.sound')}>
          <button
            type="button"
            role="radio"
            aria-checked={soundEnabled}
            onClick={() => setSoundEnabled(true)}
          >
            {t('notifications.on')}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!soundEnabled}
            onClick={() => setSoundEnabled(false)}
          >
            {t('notifications.off')}
          </button>
        </div>
      </div>
      <div className={styles.row}>
        <div>
          <b>{t('notifications.desktop')}</b>
          <span className={styles.hint}>{t('notifications.desktopHint')}</span>
        </div>
        <div className={styles.actions}>
          <div className={styles.seg} role="radiogroup" aria-label={t('notifications.desktop')}>
            <button
              type="button"
              role="radio"
              aria-checked={desktopEnabled}
              onClick={() => setDesktopEnabled(true)}
            >
              {t('notifications.on')}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!desktopEnabled}
              onClick={() => setDesktopEnabled(false)}
            >
              {t('notifications.off')}
            </button>
          </div>
          <Button
            onClick={() =>
              notify({
                tone: 'done',
                title: t('notifications.testTitle'),
                body: t('notifications.testBody'),
                forceDesktop: true,
              })
            }
          >
            <Bell size={13} strokeWidth={2} aria-hidden="true" />
            {t('notifications.test')}
          </Button>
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
