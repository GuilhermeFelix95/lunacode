import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { useClis } from '../cli/use-clis';
import { ApprovalCard } from './ApprovalCard';
import { Composer } from './Composer';
import { DecisionRow } from './DecisionRow';
import { projectName, sessionTitle } from './session-state';
import { useSessionStore, type SessionEntry } from './session.store';
import { ToolRow } from './ToolRow';
import styles from './SessionView.module.css';

export function SessionView({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const close = useSessionStore((s) => s.close);
  const { data } = useClis();
  const cliName = data?.find((c) => c.id === session.cliId)?.displayName ?? session.cliId;
  const title = sessionTitle(session.items) || t('session.untitled');

  return (
    <section className={styles.root}>
      <header className={styles.header}>
        <b className={styles.title}>{title}</b>
        <span className={styles.meta} title={session.cwd}>
          {cliName} · {projectName(session.cwd)}
        </span>
        <Button
          variant="ghost"
          iconOnly
          className={styles.close}
          aria-label={t('session.closeSession')}
          title={t('session.closeSession')}
          onClick={() => void close(session.localId)}
        >
          <X size={16} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </header>

      <div className={styles.scroll}>
        <div className={styles.column}>
          {session.items.map((item) => {
            switch (item.kind) {
              case 'user':
                return (
                  <p key={item.id} className={styles.user}>
                    {item.text}
                  </p>
                );
              case 'assistant':
                return (
                  <p key={item.id} className={styles.assistant}>
                    {item.text}
                  </p>
                );
              case 'tool':
                return <ToolRow key={item.id} item={item} />;
              case 'decision':
                return <DecisionRow key={item.id} item={item} />;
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
            <ApprovalCard key={request.id} localId={session.localId} request={request} />
          ))}
        </div>
      </div>

      <Composer session={session} cliName={cliName} />
    </section>
  );
}
