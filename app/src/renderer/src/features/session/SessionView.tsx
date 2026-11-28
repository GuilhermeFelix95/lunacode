import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, X } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { ApprovalCard } from './ApprovalCard';
import { Composer } from './Composer';
import { DecisionRow } from './DecisionRow';
import { NewAgentButton } from './NewAgentButton';
import { projectName } from './session-state';
import { useSessionStore, type SessionEntry } from './session.store';
import { ToolRow } from './ToolRow';
import styles from './SessionView.module.css';

export function SessionView({ session }: { session: SessionEntry }) {
  const { t } = useTranslation();
  const close = useSessionStore((s) => s.close);
  const changeDraftFolder = useSessionStore((s) => s.changeDraftFolder);
  const retryRestore = useSessionStore((s) => s.retryRestore);
  const locateProject = useSessionStore((s) => s.locateProject);
  const start = useSessionStore((s) => s.start);
  const { data } = useClis();
  const [candidateFolder, setCandidateFolder] = useState<string | null>(null);
  const cliName = data?.find((c) => c.id === session.cliId)?.displayName ?? session.cliId;

  const pickDraftFolder = async () => {
    const folder = await luna.dialog.pickFolder();
    if (folder) changeDraftFolder(session.localId, folder);
  };

  return (
    <section className={styles.root}>
      <header className={styles.header}>
        <b className={styles.title}>{cliName}</b>
        <NewAgentButton cwd={session.cwd} />
        {session.draft && !session.busy ? (
          <div className={styles.draftControls}>
            <Button
              variant="ghost"
              className={styles.pickerButton}
              title={session.cwd}
              onClick={() => void pickDraftFolder()}
            >
              <FolderOpen size={14} aria-hidden="true" />
              <span className={styles.folderName}>{projectName(session.cwd)}</span>
            </Button>
          </div>
        ) : (
          <span className={styles.meta} title={session.cwd}>
            {projectName(session.cwd)}
          </span>
        )}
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
          {session.draft && session.items.length === 0 && (
            <div className={styles.draftIntro}>
              <h1>{t('onboarding.conversationTitle')}</h1>
              <p>
                {t('onboarding.conversationBody', {
                  cli: cliName,
                  project: projectName(session.cwd),
                })}
              </p>
            </div>
          )}
          {session.restoring && <p role="status">{t('onboarding.restoring')}</p>}
          {session.restoreError && (
            <div className={styles.error} role="alert">
              <p>{t('onboarding.restoreError')}</p>
              <Button onClick={() => void retryRestore(session.localId)}>
                {t('onboarding.retry')}
              </Button>{' '}
              <Button
                onClick={() =>
                  void luna.dialog.pickFolder().then((folder) => {
                    if (folder) setCandidateFolder(folder);
                  })
                }
              >
                {t('onboarding.locate')}
              </Button>
              {candidateFolder && (
                <div className={styles.relocateChoice}>
                  <p>{t('onboarding.confirmProject', { folder: candidateFolder })}</p>
                  <Button
                    onClick={() => {
                      void locateProject(session.localId, candidateFolder);
                      setCandidateFolder(null);
                    }}
                  >
                    {t('onboarding.sameProject')}
                  </Button>{' '}
                  <Button
                    onClick={() => {
                      void start(session.cliId, candidateFolder);
                      setCandidateFolder(null);
                    }}
                  >
                    {t('onboarding.newProject')}
                  </Button>{' '}
                  <Button variant="ghost" onClick={() => setCandidateFolder(null)}>
                    {t('editor.cancel')}
                  </Button>
                </div>
              )}
            </div>
          )}
          {session.interrupted && !session.restoring && !session.busy && (
            <p className={styles.notice} role="status">
              {t('onboarding.interrupted')}
            </p>
          )}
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
