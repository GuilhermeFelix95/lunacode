import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button/Button';
import { Mascot } from '../../components/Mascot/Mascot';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { AgentTabs } from './AgentTabs';
import { ApprovalCard } from './ApprovalCard';
import { AsyncQuestionCard } from './AsyncQuestionCard';
import { Composer } from './Composer';
import { DecisionRow } from './DecisionRow';
import { HandoffButton } from './HandoffButton';
import { NewAgentButton } from './NewAgentButton';
import { OrchestratorButton } from '../orchestrator/OrchestratorButton';
import { projectName } from './session-state';
import { useAutoScroll } from './use-auto-scroll';
import { useSessionStore, type SessionEntry } from './session.store';
import { Markdown } from '../../components/Markdown/Markdown';
import { useLayoutStore } from '../layout/layout.store';
import { useWorkspaceStore } from '../workspace/workspace.store';
import { GtaEditionTag } from '../theme/GtaEditionTag';
import { isGtaViTheme } from '../theme/resolve-theme';
import { useResolvedTheme } from '../theme/use-resolved-theme';
import { toProjectPath } from './path-link';
import { ProjectPath } from './ProjectPath';
import { ToolRow } from './ToolRow';
import styles from './SessionView.module.css';

/** `showToggles`: the workspace tab bar is not shown, so this header is the window top bar. */
export function SessionView({
  session,
  showToggles = false,
}: {
  session: SessionEntry;
  showToggles?: boolean;
}) {
  const { t } = useTranslation();
  const retryRestore = useSessionStore((s) => s.retryRestore);
  const locateProject = useSessionStore((s) => s.locateProject);
  const start = useSessionStore((s) => s.start);
  const { data } = useClis();
  const [candidateFolder, setCandidateFolder] = useState<string | null>(null);
  const { scrollRef, contentRef, atEnd, onScroll, toEnd } = useAutoScroll(session.localId);
  const cliName = data?.find((c) => c.id === session.cliId)?.displayName ?? session.cliId;
  const isGtaVi = isGtaViTheme(useResolvedTheme());
  const { localId, cwd } = session;
  const codeSpan = useMemo(
    () =>
      function CodeSpan({ text }: { text: string }) {
        return <ProjectPath text={text} localId={localId} cwd={cwd} />;
      },
    [localId, cwd],
  );
  const handleLink = useMemo(
    () => (href: string) => {
      if (/^https?:\/\//i.test(href)) {
        useLayoutStore.getState().openBrowserUrl(href);
        return;
      }
      if (/^file:\/\//i.test(href)) {
        const cleaned = decodeURIComponent(href.replace(/^file:\/\/\/?/i, '').split('#')[0] ?? '');
        const rel = toProjectPath(cwd, cleaned);
        if (!rel) return;
        void luna.fs.stat(cwd, rel).then((stat) => {
          if (!stat.exists) return;
          if (stat.isDirectory) {
            useLayoutStore.getState().revealFolder(rel);
          } else {
            useLayoutStore.setState({ panelOpen: true });
            void useWorkspaceStore.getState().open(localId, cwd, rel);
          }
        });
      }
    },
    [cwd, localId],
  );

  return (
    <section className={styles.root}>
      <header className={showToggles ? `${styles.header} ${styles.top}` : styles.header}>
        {isGtaVi && <GtaEditionTag cliName={cliName} />}
        <AgentTabs cwd={session.cwd} />
        <OrchestratorButton session={session} />
        <HandoffButton session={session} cliName={cliName} />
        <NewAgentButton cwd={session.cwd} />
      </header>

      <div className={styles.scrollArea}>
        <div className={styles.scroll} ref={scrollRef} onScroll={onScroll}>
          <div className={styles.column} ref={contentRef}>
            {session.draft && session.items.length === 0 && (
              <div className={styles.draftIntro}>
                <Mascot size={140} />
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
                    <div key={item.id} className={styles.user}>
                      {item.text}
                      {item.images?.map((image, index) => (
                        <img
                          key={index}
                          className={styles.chatImage}
                          src={`data:${image.mimeType};base64,${image.data}`}
                          alt={t('session.image')}
                        />
                      ))}
                    </div>
                  );
                case 'assistant':
                  return (
                    <div key={item.id} className={styles.assistant}>
                      <Markdown text={item.text} codeSpan={codeSpan} onLink={handleLink} />
                    </div>
                  );
                case 'async-question':
                  return (
                    <AsyncQuestionCard
                      key={item.id}
                      localId={session.localId}
                      id={item.id}
                      questions={item.questions}
                    />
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
            {session.streaming && (
              <div className={styles.assistant}>
                <Markdown text={session.streaming} codeSpan={codeSpan} onLink={handleLink} />
              </div>
            )}
            {session.permissions.map((request) => (
              <ApprovalCard key={request.id} localId={session.localId} request={request} />
            ))}
          </div>
        </div>
        {!atEnd && (
          <button type="button" className={styles.toEnd} onClick={() => toEnd(true)}>
            {t('session.scrollToEnd')}
          </button>
        )}
      </div>

      <Composer session={session} cliName={cliName} />
    </section>
  );
}
