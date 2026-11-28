import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUp, Square } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { useClis } from '../cli/use-clis';
import { useSessionStore, type SessionEntry } from './session.store';
import styles from './Composer.module.css';

function ModeSelect({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const { data } = useClis();
  const setMode = useSessionStore((s) => s.setPermissionMode);
  const cli = data?.find((c) => c.id === session.cliId);
  if (!cli?.capabilities.switchPermissionMode) return null;

  return (
    <label className={styles.mode}>
      <span>{t('session.mode')}:</span>
      <select
        value={session.permissionMode ?? ''}
        onChange={(e) => void setMode(session.localId, e.target.value)}
      >
        {cli.permissionModes.map((mode) => (
          <option key={mode.id} value={mode.id} title={mode.description}>
            {mode.label}
            {mode.skipsApproval ? ` (${t('session.skipsApproval')})` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Composer({ session, cliName }: { session: SessionEntry; cliName: string }) {
  const { t } = useTranslation();
  const send = useSessionStore((s) => s.send);
  const interrupt = useSessionStore((s) => s.interrupt);
  const [text, setText] = useState('');
  const canSend = text.trim().length > 0 && !session.busy;

  const submit = (): void => {
    if (!canSend) return;
    const value = text.trim();
    setText('');
    void send(session.localId, value);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.box}>
        <textarea
          className={styles.input}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t('session.placeholder', { cli: cliName })}
          aria-label={t('session.placeholder', { cli: cliName })}
        />
        <div className={styles.bar}>
          <ModeSelect session={session} />
          <span className={styles.spacer} />
          {session.busy ? (
            <Button
              variant="secondary"
              iconOnly
              aria-label={t('session.stop')}
              title={t('session.stop')}
              onClick={() => void interrupt(session.localId)}
            >
              <Square size={14} strokeWidth={2} aria-hidden="true" />
            </Button>
          ) : (
            <Button
              variant="primary"
              iconOnly
              aria-label={t('session.send')}
              title={t('session.send')}
              disabled={!canSend}
              onClick={submit}
            >
              <ArrowUp size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
