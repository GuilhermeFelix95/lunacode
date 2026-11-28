import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderPlus } from 'lucide-react';
import { Menu, type MenuEntry } from '../../components/Menu/Menu';
import { luna } from '../../ipc/luna';
import { useLayoutStore } from '../layout/layout.store';
import { useSessionStore } from '../session/session.store';
import { useAgentEntries } from './use-agent-entries';
import styles from './NewSession.module.css';

/** "Add project": pick a folder (or none, which uses Luna's default folder), then the agent that will work in it. Ctrl N asks for an agent in the current folder. */
export function NewSession() {
  const { t } = useTranslation();
  const active = useSessionStore((s) => (s.activeId ? s.sessions[s.activeId] : undefined));
  const start = useSessionStore((s) => s.start);
  const collapsed = useLayoutStore((s) => !s.sidebarOpen);
  const [folder, setFolder] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const close = useCallback(() => setFolder(null), []);
  const closeChoice = useCallback(() => setChoosing(false), []);
  const sourceEntries: MenuEntry[] = [
    {
      id: 'pick',
      label: t('cli.pickFolder'),
      onSelect: () => void (async () => setFolder(await luna.dialog.pickFolder()))(),
    },
    {
      id: 'none',
      label: t('cli.noFolder'),
      description: t('cli.noFolderHint'),
      onSelect: () => void (async () => setFolder(await luna.workspace.defaultFolder()))(),
    },
  ];
  const entries = useAgentEntries((cli) => {
    if (folder) void start(cli.id, folder);
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        void (async () => setFolder(active?.cwd ?? (await luna.workspace.defaultFolder())))();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active?.cwd]);

  return (
    <div className={styles.root}>
      <button
        type="button"
        className={styles.trigger}
        aria-label={t('cli.addProject')}
        data-collapsed={collapsed || undefined}
        title={collapsed ? t('cli.addProject') : undefined}
        onClick={() => setChoosing(true)}
      >
        <FolderPlus size={15} strokeWidth={1.75} aria-hidden="true" />
        {!collapsed && <span>{t('cli.addProject')}</span>}
      </button>
      {choosing && (
        <div className={styles.backdrop}>
          <div className={styles.dialog}>
            <p className={styles.dialogTitle}>{t('cli.addProject')}</p>
            <Menu
              numbered
              entries={sourceEntries}
              label={t('cli.addProject')}
              onClose={closeChoice}
            />
          </div>
        </div>
      )}
      {folder && (
        <div className={styles.backdrop}>
          <div className={styles.dialog}>
            <p className={styles.dialogTitle}>{t('cli.chooseAgent')}</p>
            <Menu numbered entries={entries} label={t('cli.chooseAgent')} onClose={close} />
          </div>
        </div>
      )}
    </div>
  );
}
