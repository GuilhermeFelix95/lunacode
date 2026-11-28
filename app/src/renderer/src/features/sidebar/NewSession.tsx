import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, Plus } from 'lucide-react';
import { Kbd } from '../../components/Kbd/Kbd';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { useSessionStore } from '../session/session.store';
import styles from './NewSession.module.css';

export function NewSession() {
  const { t } = useTranslation();
  const { data } = useClis();
  const active = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));
  const start = useSessionStore((s) => s.start);
  const available = data?.filter((cli) => cli.detection.status === 'installed') ?? [];
  const cli = available.find((entry) => entry.id === active?.cliId) ?? available[0];
  const create = useCallback(
    async (pickProject: boolean) => {
      if (!cli) return;
      const cwd = pickProject
        ? await luna.dialog.pickFolder()
        : (active?.cwd ?? (await luna.workspace.defaultFolder()));
      if (cwd) await start(cli.id, cwd);
    },
    [active?.cwd, cli, start],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        void create(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [create]);

  return (
    <div className={styles.root}>
      <button
        type="button"
        className={styles.trigger}
        disabled={!cli}
        onClick={() => void create(false)}
      >
        <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
        <span>{t('cli.newSession')}</span>
        <Kbd>Ctrl N</Kbd>
      </button>
      <button
        type="button"
        className={styles.trigger}
        disabled={!cli}
        onClick={() => void create(true)}
      >
        <FolderOpen size={15} strokeWidth={1.75} aria-hidden="true" />
        <span>{t('cli.openProject')}</span>
      </button>
    </div>
  );
}
