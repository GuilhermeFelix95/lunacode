import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { useClis } from '../cli/use-clis';
import { cliHint, useStartSession } from '../sidebar/use-start-session';
import { GtaEditionTag } from '../theme/GtaEditionTag';
import { isGtaViTheme } from '../theme/resolve-theme';
import { useResolvedTheme } from '../theme/use-resolved-theme';
import styles from './EmptyState.module.css';

/** Shown when no session is open: the detected CLIs, each with a way to start a session. */
export function EmptyState() {
  const { t } = useTranslation();
  const { data, isPending, isError } = useClis();
  const startWith = useStartSession();
  const isGtaVi = isGtaViTheme(useResolvedTheme());

  return (
    <div className={styles.root}>
      {isGtaVi && <GtaEditionTag cliName="Luna" />}
      <h1 className={styles.title}>{t('workspace.emptyTitle')}</h1>
      <p className={styles.hint}>{t('workspace.empty')}</p>
      {isPending && <p className={styles.hint}>{t('status.loading')}</p>}
      {isError && <p className={styles.hint}>{t('cli.error')}</p>}
      <ul className={styles.list}>
        {(data ?? []).map((cli) => (
          <li key={cli.id} className={styles.item}>
            <span className={styles.name}>{cli.displayName}</span>
            <span className={styles.hint}>{cliHint(cli, t)}</span>
            <Button
              variant="secondary"
              disabled={cli.detection.status === 'not-installed'}
              onClick={() => void startWith(cli, false)}
            >
              {t('cli.newSession')}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
