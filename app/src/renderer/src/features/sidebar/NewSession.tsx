import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, Plus } from 'lucide-react';
import { Kbd } from '../../components/Kbd/Kbd';
import { Menu, type MenuEntry } from '../../components/Menu/Menu';
import { useClis } from '../cli/use-clis';
import { cliHint, useStartSession } from './use-start-session';
import styles from './NewSession.module.css';

export function NewSession() {
  const { t } = useTranslation();
  const { data } = useClis();
  const startWith = useStartSession();
  const [open, setOpen] = useState(false);
  const [pickProject, setPickProject] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setPickProject(false);
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const entries: MenuEntry[] = (data ?? []).map((cli) => ({
    id: cli.id,
    label: cli.displayName,
    hint: cliHint(cli, t),
    disabled: cli.detection.status === 'not-installed',
    onSelect: () => void startWith(cli, pickProject),
  }));

  return (
    <div className={styles.root}>
      {open && (
        <div className={styles.popover}>
          <Menu
            entries={entries}
            label={pickProject ? t('cli.openProject') : t('cli.newSession')}
            onClose={close}
          />
        </div>
      )}
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setPickProject(false);
          setOpen((v) => !v);
        }}
      >
        <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
        <span>{t('cli.newSession')}</span>
        <Kbd>Ctrl N</Kbd>
      </button>
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        onClick={() => {
          setPickProject(true);
          setOpen(true);
        }}
      >
        <FolderOpen size={15} strokeWidth={1.75} aria-hidden="true" />
        <span>{t('cli.openProject')}</span>
      </button>
    </div>
  );
}
