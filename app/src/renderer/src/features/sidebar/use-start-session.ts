import type { TFunction } from 'i18next';
import type { CliSummary } from '@luna/shared';
import { luna } from '../../ipc/luna';
import { useSessionStore } from '../session/session.store';

/**
 * Starts a session with the given CLI in Luna's own default folder, or, with `pickProject`,
 * in a folder the user picks.
 */
export function useStartSession(): (cli: CliSummary, pickProject: boolean) => Promise<void> {
  const start = useSessionStore((s) => s.start);
  return async (cli, pickProject) => {
    const cwd = pickProject ? await luna.dialog.pickFolder() : await luna.workspace.defaultFolder();
    if (cwd) await start(cli.id, cwd);
  };
}

/** Short muted text about a detected CLI: version and login, or why it is unavailable. */
export function cliHint(cli: CliSummary, t: TFunction): string {
  const { detection } = cli;
  if (detection.status === 'not-installed') return t('cli.notInstalled');
  const version = detection.version ? `v${detection.version} · ` : '';
  return `${version}${t(`cli.auth.${detection.auth}`)}`;
}
