import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { Diff } from '../../components/Diff/Diff';
import { luna } from '../../ipc/luna';
import { parseUnifiedDiff } from './unified-diff';
import styles from './DiffPane.module.css';

interface Props {
  root: string;
  /** Path relative to the session folder. */
  path: string;
  onOpenFile(): void;
}

/** Read-only diff of one changed file against HEAD. */
export function DiffPane({ root, path, onOpenFile }: Props) {
  const { t } = useTranslation();
  const [force, setForce] = useState(false);
  const query = useQuery({
    queryKey: ['git', 'diff', root, path, force],
    queryFn: () => luna.git.diff(root, path, force),
    refetchInterval: 3000,
  });

  let body: ReactNode;
  if (query.isPending) {
    body = (
      <div className={styles.skeleton} aria-busy="true" aria-label={t('git.loading')}>
        {[60, 85, 40, 70].map((w, i) => (
          <span key={i} style={{ width: `${w}%` }} />
        ))}
      </div>
    );
  } else if (query.isError) {
    body = (
      <div className={styles.center} role="alert">
        <b>{t('git.diffFailed')}</b>
        <span>{query.error.message}</span>
        <Button onClick={() => void query.refetch()}>{t('git.tryAgain')}</Button>
      </div>
    );
  } else if (query.data.kind === 'empty') {
    body = (
      <div className={styles.center}>
        <b>{t('git.diffEmpty')}</b>
      </div>
    );
  } else if (query.data.kind === 'binary') {
    body = (
      <div className={styles.center}>
        <b>{t('git.diffBinary')}</b>
      </div>
    );
  } else if (query.data.kind === 'large') {
    body = (
      <div className={styles.center}>
        <b>{t('git.diffLarge', { lines: query.data.lines })}</b>
        <Button onClick={() => setForce(true)}>{t('git.openAnyway')}</Button>
      </div>
    );
  } else {
    body = (
      <div className={styles.scroll}>
        <Diff
          hunks={parseUnifiedDiff(query.data.patch)}
          hunkLabel={(i, total) => t('git.hunk', { index: i + 1, total })}
        />
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.crumb}>
        <span className={styles.path} title={path}>
          {path}
        </span>
        <Button variant="ghost" onClick={onOpenFile}>
          {t('git.openFile')}
        </Button>
      </div>
      {body}
    </div>
  );
}
