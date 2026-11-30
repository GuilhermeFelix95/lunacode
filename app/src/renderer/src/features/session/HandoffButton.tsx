import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { HandoffModal } from './HandoffModal';
import type { SessionEntry } from './session.store';

/** Header button: opens the handoff modal to transfer this session to any agent with model/effort/context options. */
export function HandoffButton({ session, cliName }: { session: SessionEntry; cliName: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const empty = session.items.length === 0 || session.restoring;

  return (
    <>
      <Button
        variant="ghost"
        iconOnly
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('handoff.title')}
        title={empty ? t('handoff.empty') : t('handoff.title')}
        disabled={empty}
        onClick={() => setOpen(true)}
      >
        <ArrowRightLeft size={16} strokeWidth={1.75} aria-hidden="true" />
      </Button>
      {open && <HandoffModal session={session} cliName={cliName} onClose={() => setOpen(false)} />}
    </>
  );
}
