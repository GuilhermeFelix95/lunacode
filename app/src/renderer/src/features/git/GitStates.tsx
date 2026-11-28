import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { luna } from '../../ipc/luna';
import { useGitStatus, useRefreshGit } from './use-git';
import type { GitStatusResult } from '@luna/shared';
import styles from './Git.module.css';

type Ready = Extract<GitStatusResult, { state: 'ok' }>;

/**
 * Handles the states shared by the Changes and Git tabs (loading, no git, no repo, error).
 * Renders `children` only when the folder is a repository.
 */
export function GitGate({ root, children }: { root: string; children(status: Ready): ReactNode }) {
  const { t } = useTranslation();
  const query = useGitStatus(root);
  const refresh = useRefreshGit();
  const [initFailed, setInitFailed] = useState<string | null>(null);
  const [initing, setIniting] = useState(false);

  if (query.isPending) {
    return (
      <div className={styles.skeleton} aria-busy="true" aria-label={t('git.loading')}>
        {[70, 55, 80, 45].map((w, i) => (
          <span key={i} style={{ width: `${w}%` }} />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className={styles.note} data-kind="error" role="alert">
        <span>
          <b>{t('git.readFailed')}</b> {query.error.message}
        </span>
        <div className={styles.row}>
          <Button onClick={() => void query.refetch()}>{t('git.tryAgain')}</Button>
        </div>
      </div>
    );
  }
  const status = query.data;
  if (status.state === 'no-git') {
    return (
      <div className={styles.note} data-kind="error" role="alert">
        <span>
          <b>{t('git.noGit')}</b> {t('git.noGitHint')}
        </span>
        <div className={styles.row}>
          <Button onClick={() => void query.refetch()}>{t('git.tryAgain')}</Button>
        </div>
      </div>
    );
  }
  if (status.state === 'no-repo') {
    return (
      <div className={styles.empty}>
        <b>{t('git.noRepo')}</b>
        <span>{t('git.noRepoHint')}</span>
        <Button
          loading={initing}
          onClick={() => {
            setIniting(true);
            setInitFailed(null);
            void luna.git
              .init(root)
              .then((r) => {
                if (!r.ok) setInitFailed('message' in r ? r.message : t('git.actionFailed'));
                return refresh();
              })
              .catch((e: unknown) => setInitFailed(e instanceof Error ? e.message : String(e)))
              .finally(() => setIniting(false));
          }}
        >
          {t('git.init')}
        </Button>
        {initFailed && (
          <span className={styles.errorText} role="alert">
            {initFailed}
          </span>
        )}
      </div>
    );
  }
  return children(status);
}
