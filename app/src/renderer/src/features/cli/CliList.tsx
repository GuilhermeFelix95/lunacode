import { useTranslation } from 'react-i18next';
import type { CliSummary } from '@luna/shared';
import { luna } from '../../ipc/luna';
import { useSessionStore } from '../session/session.store';
import { useClis } from './use-clis';
import styles from './CliList.module.css';

function CliRow({ cli }: { cli: CliSummary }) {
  const { t } = useTranslation();
  const start = useSessionStore((s) => s.start);
  const { detection } = cli;

  const newSession = async (): Promise<void> => {
    const cwd = await luna.dialog.pickFolder();
    if (cwd) await start(cli.id, cwd);
  };

  return (
    <li className={styles.row}>
      <strong>{cli.displayName}</strong>
      {detection.status === 'not-installed' ? (
        <span className={styles.muted}>{t('cli.notInstalled')}</span>
      ) : (
        <>
          <span className={styles.muted}>
            {detection.version ? `v${detection.version} · ` : ''}
            {t(`cli.auth.${detection.auth}`)}
          </span>
          <button type="button" onClick={() => void newSession()}>
            {t('cli.newSession')}
          </button>
        </>
      )}
    </li>
  );
}

export function CliList() {
  const { t } = useTranslation();
  const { data, isPending, isError } = useClis();

  if (isPending) return <p className={styles.muted}>{t('status.loading')}</p>;
  if (isError) return <p className={styles.muted}>{t('cli.error')}</p>;
  return (
    <ul className={styles.list}>
      {data.map((cli) => (
        <CliRow key={cli.id} cli={cli} />
      ))}
    </ul>
  );
}
