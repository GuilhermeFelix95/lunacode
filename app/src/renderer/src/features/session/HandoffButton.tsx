import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { Menu } from '../../components/Menu/Menu';
import { useAgentEntries } from '../sidebar/use-agent-entries';
import { buildHandoffBrief } from './handoff';
import { useSessionStore, type SessionEntry } from './session.store';
import styles from './SessionView.module.css';

/** Header button: continue this session's work in another agent, in a new tab on the same folder. */
export function HandoffButton({ session, cliName }: { session: SessionEntry; cliName: string }) {
  const { t } = useTranslation();
  const start = useSessionStore((s) => s.start);
  const send = useSessionStore((s) => s.send);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const entries = useAgentEntries((cli) => {
    const brief = buildHandoffBrief(session.items, cliName, session.cwd);
    void start(cli.id, session.cwd).then(() => {
      const id = useSessionStore.getState().activeId;
      if (id) void send(id, t('handoff.shown', { from: cliName }), brief);
    });
  }).filter((entry) => entry.id !== session.cliId);
  const empty = session.items.length === 0 || session.restoring;

  return (
    <div className={styles.agentMenu}>
      <Button
        variant="ghost"
        iconOnly
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('handoff.title')}
        title={empty ? t('handoff.empty') : t('handoff.title')}
        disabled={empty}
        onClick={() => setOpen((o) => !o)}
      >
        <ArrowRightLeft size={16} strokeWidth={1.75} aria-hidden="true" />
      </Button>
      {open && (
        <div className={styles.agentPopup}>
          <Menu entries={entries} label={t('handoff.choose')} onClose={close} />
        </div>
      )}
    </div>
  );
}
