import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { luna } from '../../ipc/luna';
import { ProjectReporter } from '../plugins/ProjectReporter';
import { PluginStatusItems } from '../plugins/PluginStatusItems';
import { AppInfoBadge } from '../app-info/AppInfoBadge';
import { useClis } from '../cli/use-clis';
import { BranchSwitcher } from '../git/BranchSwitcher';
import { GtaEditionTag } from '../theme/GtaEditionTag';
import { isGtaViTheme } from '../theme/resolve-theme';
import { ThemeToggle } from '../theme/ThemeToggle';
import { useResolvedTheme } from '../theme/use-resolved-theme';
import { deriveSessionStatus, projectName } from './session-state';
import { useSessionStore } from './session.store';
import { modeLabel } from './cli-text';
import { ContextMeter } from './ContextMeter';
import styles from './StatusInfo.module.css';

/** Status bar content: active CLI and mode on the left, session counts and app info on the right. */
export function StatusInfo() {
  const { t } = useTranslation();
  const { data } = useClis();
  const sessions = useSessionStore((s) => s.sessions);
  const active = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));

  const hasActive = active !== undefined;
  useEffect(() => {
    if (!hasActive) void luna.plugins.setProject(null, null);
  }, [hasActive]);

  const all = Object.values(sessions);
  const needsYou = all.filter((s) => deriveSessionStatus(s) === 'needs-you').length;
  const cli = active ? data?.find((c) => c.id === active.cliId) : undefined;
  const mode = cli?.permissionModes.find((m) => m.id === active?.permissionMode);
  const isGtaVi = isGtaViTheme(useResolvedTheme());

  return (
    <>
      {active && <ProjectReporter cwd={active.cwd} />}
      {isGtaVi ? (
        <GtaEditionTag cliName={cli ? cli.displayName : 'Luna'} />
      ) : (
        cli && <span>{cli.displayName}</span>
      )}
      {mode && (
        <span>
          {t('session.mode')}: {modeLabel(t, mode)}
        </span>
      )}
      {active && <span title={active.cwd}>{projectName(active.cwd)}</span>}
      {active && <BranchSwitcher root={active.cwd} />}
      {active?.context && <ContextMeter used={active.context.used} max={active.context.max} />}
      <span className={styles.right}>
        <span>{t('status.sessions', { count: all.length })}</span>
        {needsYou > 0 && <span>{t('status.needsYou', { count: needsYou })}</span>}
        <PluginStatusItems />
        <AppInfoBadge />
        <ThemeToggle />
      </span>
    </>
  );
}
