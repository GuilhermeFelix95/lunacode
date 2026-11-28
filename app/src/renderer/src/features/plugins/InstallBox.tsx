import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { PluginErrorCode, PluginPreview } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { luna } from '../../ipc/luna';
import { usePluginDrafts, useRefreshPlugins } from './use-plugins';
import styles from './Plugins.module.css';

type Phase =
  | { kind: 'idle' }
  | { kind: 'cloning'; opId: string; source: string }
  | { kind: 'trust'; preview: PluginPreview; saving: boolean };

/** The install field, the cloning progress and the trust step before a clone is kept. */
export function InstallBox() {
  const { t } = useTranslation();
  const refresh = useRefreshPlugins();
  const drafts = usePluginDrafts().data;
  const [source, setSource] = useState('');
  const [ref, setRef] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [error, setError] = useState<PluginErrorCode | null>(null);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    await start(source.trim(), ref.trim() || null);
  }

  async function start(text: string, gitRef: string | null): Promise<void> {
    if (!text) return;
    const opId = crypto.randomUUID();
    setError(null);
    setPhase({ kind: 'cloning', opId, source: text });
    const result = await luna.plugins.prepare(text, gitRef, opId);
    if (result.ok) {
      setPhase({ kind: 'trust', preview: result.preview, saving: false });
      return;
    }
    setPhase({ kind: 'idle' });
    if (result.code !== 'cancelled') setError(result.code);
  }

  async function chooseFolder(): Promise<void> {
    const picked = await luna.dialog.pickFolder();
    if (picked) setSource(picked);
  }

  async function decline(preview: PluginPreview): Promise<void> {
    await luna.plugins.cancel({ stagingId: preview.stagingId });
    setPhase({ kind: 'idle' });
  }

  async function accept(preview: PluginPreview): Promise<void> {
    setPhase({ kind: 'trust', preview, saving: true });
    const result = await luna.plugins.confirm(preview.stagingId);
    setPhase({ kind: 'idle' });
    if (result.ok) {
      setSource('');
      setRef('');
      await refresh();
    } else {
      setError(result.code);
    }
  }

  if (phase.kind === 'trust') {
    const { preview, saving } = phase;
    return (
      <div className={styles.confirm} role="alertdialog" aria-labelledby="trust-title">
        <b id="trust-title">{t('plugins.trust.title')}</b>
        <dl className={styles.kv}>
          <dt>{t('plugins.trust.repository')}</dt>
          <dd>{preview.repo}</dd>
          <dt>{t('plugins.trust.commit')}</dt>
          <dd>{preview.commit}</dd>
          <dt>{t('plugins.trust.version')}</dt>
          <dd>
            {t('plugins.trust.versionValue', { version: preview.version, api: preview.apiVersion })}
          </dd>
        </dl>
        <p className={styles.note}>{t('plugins.trust.warning')}</p>
        <div className={styles.row}>
          <Button disabled={saving} onClick={() => void decline(preview)}>
            {t('plugins.cancel')}
          </Button>
          <Button variant="primary" loading={saving} onClick={() => void accept(preview)}>
            {t('plugins.install')}
          </Button>
        </div>
      </div>
    );
  }

  const cloning = phase.kind === 'cloning';
  return (
    <div className={styles.install}>
      {drafts && drafts.drafts.length > 0 && (
        <div className={styles.drafts}>
          <b>{t('plugins.drafts.title')}</b>
          <span className={styles.hint}>{t('plugins.drafts.hint', { dir: drafts.dir })}</span>
          <ul className={styles.list}>
            {drafts.drafts.map((d) => (
              <li key={d.id} className={styles.plugin}>
                <span className={styles.text}>
                  <b>{d.name}</b>
                  <span className={styles.hint}>
                    {d.id} · {d.version}
                  </span>
                </span>
                <Button
                  variant="primary"
                  disabled={cloning}
                  onClick={() => void start(d.path, null)}
                >
                  {t('plugins.install')}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <form className={styles.installRow} onSubmit={(e) => void submit(e)}>
        <input
          className={styles.input}
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder={t('plugins.sourcePlaceholder')}
          aria-label={t('plugins.sourceLabel')}
          disabled={cloning}
          spellCheck={false}
        />
        <Button type="button" disabled={cloning} onClick={() => void chooseFolder()}>
          {t('plugins.chooseFolder')}
        </Button>
        <input
          className={`${styles.input} ${styles.ref}`}
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          placeholder={t('plugins.refPlaceholder')}
          aria-label={t('plugins.refLabel')}
          disabled={cloning}
          spellCheck={false}
        />
        <Button type="submit" variant="primary" disabled={cloning || !source.trim()}>
          {t('plugins.install')}
        </Button>
      </form>
      {cloning ? (
        <div className={styles.progress} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <span>{t('plugins.cloning', { source: phase.source })}</span>
          <Button onClick={() => void luna.plugins.cancel({ opId: phase.opId })}>
            {t('plugins.cancel')}
          </Button>
        </div>
      ) : error ? (
        <p className={styles.error} role="alert">
          {t(`plugins.errors.${error}`)}
        </p>
      ) : (
        <span className={styles.hint}>{t('plugins.installHint')}</span>
      )}
    </div>
  );
}
