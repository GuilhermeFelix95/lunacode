import { Fragment, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueries } from '@tanstack/react-query';
import { Gauge } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CliSummary, UsageWindow } from '@luna/shared';
import { AgentIcon } from '../../components/AgentIcon/AgentIcon';
import { useOverlay } from '../../components/overlay/overlay';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { useLayoutStore } from '../layout/layout.store';
import { timeUntil, usageLevel } from './usage-format';
import styles from './UsagePanel.module.css';

const REFRESH_MS = 5 * 60_000;

/** Sidebar button that opens a balloon with the plan limits (5 hours, weekly) of every signed-in CLI. */
export function UsagePanel() {
  const { t } = useTranslation();
  const collapsed = useLayoutStore((s) => !s.sidebarOpen);
  const clis = useClis().data ?? [];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; bottom: number }>({ left: 0, bottom: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const balloonRef = useRef<HTMLDivElement>(null);
  useOverlay(open);
  const shown = clis.filter(
    (c) => c.detection.status === 'installed' && c.detection.auth !== 'logged-out',
  );

  // Loaded in the background so the balloon opens already complete.
  const usages = useQueries({
    queries: shown.map((cli) => ({
      queryKey: ['usage', cli.id],
      queryFn: async () => luna.session.usageFor(cli.id, await luna.workspace.defaultFolder()),
      staleTime: REFRESH_MS,
      refetchInterval: REFRESH_MS,
      retry: false,
    })),
  });
  const loaded = shown.flatMap((cli, i) => {
    const windows = usages[i]?.data?.windows ?? [];
    return windows.length > 0 ? [{ cli, windows }] : [];
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointer = (e: MouseEvent): void => {
      const target = e.target as Node;
      if (!ref.current?.contains(target) && !balloonRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  if (loaded.length === 0) return null;
  return (
    <div className={styles.root} ref={ref}>
      <button
        type="button"
        className={styles.button}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-collapsed={collapsed || undefined}
        title={collapsed ? t('usage.title') : undefined}
        onClick={(e) => {
          // The balloon is portaled out of the sidebar (it clips overflow), so place it by hand.
          const r = e.currentTarget.getBoundingClientRect();
          setPos(
            collapsed
              ? { left: r.right + 8, bottom: window.innerHeight - r.bottom }
              : { left: r.left, bottom: window.innerHeight - r.top + 8 },
          );
          setOpen((v) => !v);
        }}
      >
        <Gauge size={15} strokeWidth={1.75} aria-hidden="true" />
        {!collapsed && <span>{t('usage.title')}</span>}
      </button>
      {open &&
        createPortal(
          <div
            ref={balloonRef}
            className={styles.balloon}
            style={pos}
            role="dialog"
            aria-label={t('usage.title')}
          >
            {loaded.map(({ cli, windows }) => (
              <CliUsage key={cli.id} cli={cli} windows={windows} />
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}

function CliUsage({ cli, windows }: { cli: CliSummary; windows: UsageWindow[] }) {
  return (
    <div className={styles.cli}>
      <div className={styles.name}>
        <AgentIcon cliId={cli.id} size={14} />
        <span>{cli.displayName}</span>
      </div>
      {windows.map((w, i) => (
        <Fragment key={`${w.group ?? ''}-${w.id}`}>
          {w.group && w.group !== windows[i - 1]?.group && (
            <div className={styles.group}>{w.group}</div>
          )}
          <WindowRow window={w} />
        </Fragment>
      ))}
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
