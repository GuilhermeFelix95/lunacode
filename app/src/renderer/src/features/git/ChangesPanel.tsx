import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { GitGate } from './GitStates';
import { UpdatedNote } from './UpdatedNote';
import styles from './Git.module.css';

/** Rows beyond this are not drawn; the footer says how many were left out. */
export const MAX_CHANGES = 500;

interface Props {
  root: string;
  /** Diff tab path that is currently open, if any. */
  activePath: string | null;
  onOpenDiff(path: string): void;
  onGoToGit(): void;
}

export function ChangesPanel({ root, activePath, onOpenDiff, onGoToGit }: Props) {
  const { t } = useTranslation();
  return (
    <GitGate root={root}>
      {(status) => {
        const { changes } = status;
        const shown = changes.slice(0, MAX_CHANGES);
        const name = status.branch ?? status.head ?? '';
        return (
          <div className={styles.panel}>
            <div className={styles.head}>
              <span className={styles.cur} aria-hidden="true" />
              <b className={styles.headName} title={name}>
                {status.branch ?? t('git.detached', { head: status.head })}
              </b>
              <span className={styles.headRight}>
                {status.merging
                  ? t('git.merging')
                  : changes.length === 0
                    ? t('git.clean')
                    : t('git.changedCount', { count: changes.length })}
              </span>
            </div>

            <UpdatedNote changes={changes} />

            {status.merging && changes.some((c) => c.status === 'C') && (
              <div className={styles.note} data-kind="error" role="alert">
                <span>
                  {t('git.conflicts', { count: changes.filter((c) => c.status === 'C').length })}
                </span>
              </div>
            )}

            {changes.length === 0 ? (
              <div className={styles.empty}>
                <b>{status.head ? t('git.noChanges') : t('git.noCommits')}</b>
                <span>{status.head ? t('git.noChangesHint') : t('git.noCommitsHint')}</span>
                {status.head && <Button onClick={onGoToGit}>{t('git.goToGit')}</Button>}
              </div>
            ) : (
              <ul className={styles.list} aria-label={t('explorer.changes')}>
                {[...shown]
                  .sort((a, b) => Number(b.status === 'C') - Number(a.status === 'C'))
                  .map((c) => (
                    <li key={c.path}>
                      <button
                        type="button"
                        className={styles.item}
                        aria-current={activePath === c.path || undefined}
                        title={c.path}
                        onClick={() => onOpenDiff(c.path)}
                      >
                        <span className={styles.mark} data-status={c.status}>
                          {c.status === '?' ? 'U' : c.status}
                          <span className={styles.sr}>{t(`git.status.${c.status}`)}</span>
                        </span>
                        <span className={styles.itemName}>{c.path}</span>
                        <span className={styles.itemRight}>
                          {c.status === 'C'
                            ? t('git.conflict')
                            : c.added === null
                              ? ''
                              : `+${c.added} −${c.removed}`}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
            {changes.length > MAX_CHANGES && (
              <p className={styles.more}>
                {t('git.moreNotShown', { count: changes.length - MAX_CHANGES })}
              </p>
            )}
          </div>
        );
      }}
    </GitGate>
  );
}
