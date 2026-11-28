import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useClis } from '../cli/use-clis';
import { PermissionPrompt } from './PermissionPrompt';
import { useSessionStore, type SessionEntry } from './session.store';
import styles from './SessionView.module.css';

function Composer({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const send = useSessionStore((s) => s.send);
  const interrupt = useSessionStore((s) => s.interrupt);
  const [text, setText] = useState('');

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const value = text.trim();
    if (!value || session.busy) return;
    setText('');
    void send(session.localId, value);
  };

  return (
    <form className={styles.composer} onSubmit={submit}>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={t('session.placeholder')}
        aria-label={t('session.placeholder')}
      />
      {session.busy ? (
        <button type="button" onClick={() => void interrupt(session.localId)}>
          {t('session.stop')}
        </button>
      ) : (
        <button type="submit">{t('session.send')}</button>
      )}
    </form>
  );
}

function ModeSelect({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const { data } = useClis();
  const setMode = useSessionStore((s) => s.setPermissionMode);
  const cli = data?.find((c) => c.id === session.cliId);
  if (!cli?.capabilities.switchPermissionMode) return null;

  return (
    <label className={styles.mode}>
      <span>{t('session.mode')}</span>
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

export function SessionView({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const close = useSessionStore((s) => s.close);

  return (
    <section className={styles.root}>
      <header className={styles.header}>
        <span className={styles.cwd} title={session.cwd}>
          {session.cwd}
        </span>
        <ModeSelect session={session} />
        <button type="button" onClick={() => void close(session.localId)}>
          {t('session.close')}
        </button>
      </header>

      <div className={styles.messages}>
        {session.items.map((item) => {
          switch (item.kind) {
            case 'user':
            case 'assistant':
              return (
                <p key={item.id} className={styles[item.kind]}>
                  {item.text}
                </p>
              );
            case 'tool':
              return (
                <details key={item.id} className={styles.tool}>
                  <summary>
                    {item.name}
                    {item.output === undefined ? ' …' : item.isError ? ' ✕' : ' ✓'}
                  </summary>
                  <pre className={styles.code}>{JSON.stringify(item.input, null, 2)}</pre>
                  {item.output !== undefined && <pre className={styles.code}>{item.output}</pre>}
                </details>
              );
            case 'error':
              return (
                <p key={item.id} className={styles.error} role="alert">
                  {item.message}
                </p>
              );
          }
        })}
        {session.streaming && <p className={styles.assistant}>{session.streaming}</p>}
        {session.permissions.map((request) => (
          <PermissionPrompt key={request.id} localId={session.localId} request={request} />
        ))}
      </div>

      <Composer session={session} />
    </section>
  );
}
