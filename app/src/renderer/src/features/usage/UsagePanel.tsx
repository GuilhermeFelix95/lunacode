import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { CliSummary, UsageWindow } from '@luna/shared';
import { AgentIcon } from '../../components/AgentIcon/AgentIcon';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { useLayoutStore } from '../layout/layout.store';
import { timeUntil, usageLevel } from './usage-format';
import styles from './UsagePanel.module.css';

const REFRESH_MS = 5 * 60_000;

/** Plan limits (5 hours, weekly) of every signed-in CLI, as each CLI reports them. */
export function UsagePanel() {
  const { t } = useTranslation();
  const collapsed = useLayoutStore((s) => !s.sidebarOpen);
  const clis = useClis().data ?? [];
  const shown = clis.filter(
    (c) => c.detection.status === 'installed' && c.detection.auth !== 'logged-out',
  );
  if (collapsed || shown.length === 0) return null;
  return (
    <section className={styles.root} aria-label={t('usage.title')}>
      <h2 className={styles.title}>{t('usage.title')}</h2>
      {shown.map((cli) => (
        <CliUsage key={cli.id} cli={cli} />
      ))}
    </section>
  );
}

function CliUsage({ cli }: { cli: CliSummary }) {
  const { t } = useTranslation();
  const usage = useQuery({
    queryKey: ['usage', cli.id],
    queryFn: async () => luna.session.usageFor(cli.id, await luna.workspace.defaultFolder()),
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
    retry: false,
  });
  const windows = usage.data?.windows ?? [];
  if (!usage.isPending && windows.length === 0) return null;
  return (
    <div className={styles.cli}>
      <div className={styles.name}>
        <AgentIcon cliId={cli.id} size={14} />
        <span>{cli.displayName}</span>
      </div>
      {usage.isPending ? (
        <div className={styles.skeleton} aria-busy="true" aria-label={t('usage.loading')} />
      ) : (
        windows.map((w) => <WindowRow key={w.id} window={w} />)
      )}
    </div>
  );
}

function WindowRow({ window: w }: { window: UsageWindow }) {
  const { t } = useTranslation();
  const percent = Math.round(Math.min(Math.max(w.usedPercent, 0), 100));
  const left = timeUntil(w.resetsAt, Date.now());
  const reset = left ? t('usage.resetsIn', { time: left }) : '';
  return (
    <div className={styles.window} data-level={usageLevel(percent)} title={reset || undefined}>
      <span className={styles.label}>{t(`usage.${w.id}`)}</span>
      <span className={styles.bar} aria-hidden="true">
        <span className={styles.fill} style={{ width: `${percent}%` }} />
      </span>
      <span className={styles.percent}>{percent}%</span>
      {reset && <span className={styles.reset}>{reset}</span>}
    </div>
  );
}
