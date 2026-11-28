import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { Menu } from '../../components/Menu/Menu';
import { useAgentEntries } from '../sidebar/use-agent-entries';
import { useSessionStore } from './session.store';
import styles from './SessionView.module.css';

/** "+" in the session header: pick an agent to start a new session in the same folder. */
export function NewAgentButton({ cwd }: { cwd: string }) {
  const { t } = useTranslation();
  const start = useSessionStore((s) => s.start);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const entries = useAgentEntries((cli) => void start(cli.id, cwd));

  return (
    <div className={styles.agentMenu}>
      <Button
        variant="ghost"
        iconOnly
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('cli.newSession')}
        title={t('cli.newSession')}
        onClick={() => setOpen((o) => !o)}
      >
        <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
      </Button>
      {open && (
        <div className={styles.agentPopup}>
          <Menu numbered entries={entries} label={t('cli.chooseAgent')} onClose={close} />
        </div>
      )}
    </div>
  );
}
