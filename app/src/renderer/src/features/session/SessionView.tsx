import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GitFork, RotateCcw, Search } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { Mascot } from '../../components/Mascot/Mascot';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { AgentTabs } from './AgentTabs';
import { ApprovalCard } from './ApprovalCard';
import { AsyncQuestionCard } from './AsyncQuestionCard';
import { Composer } from './Composer';
import { DecisionRow } from './DecisionRow';
import { FindBar } from './FindBar';
import { HandoffButton } from './HandoffButton';
import { buildHandoffBrief } from './handoff';
import { NewAgentButton } from './NewAgentButton';
import { OrchestratorButton } from '../orchestrator/OrchestratorButton';
import { projectName } from './session-state';
import type { ChatItem } from './session.reducer';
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
import { ToolGroup } from './ToolGroup';
import { ToolRow } from './ToolRow';
import styles from './SessionView.module.css';

type ToolItem = Extract<ChatItem, { kind: 'tool' }>;
type RenderBlock =
  { kind: 'item'; item: ChatItem } | { kind: 'tool-group'; id: string; items: ToolItem[] };

function groupChatItems(items: readonly ChatItem[]): RenderBlock[] {
  const blocks: RenderBlock[] = [];
  let tools: ToolItem[] = [];
  const flushTools = (): void => {
    if (tools.length === 1 && tools[0]) {
      blocks.push({ kind: 'item', item: tools[0] });
    } else if (tools.length > 1 && tools[0]) {
      blocks.push({ kind: 'tool-group', id: `group-${tools[0].id}`, items: tools });
    }
    tools = [];
  };
  for (const item of items) {
    if (item.kind === 'tool') {
      tools.push(item);
    } else {
      flushTools();
      blocks.push({ kind: 'item', item });
    }
  }
  flushTools();
  return blocks;
}

function itemText(item: ChatItem): string {
  if (item.kind === 'user' || item.kind === 'assistant') return item.text;
  if (item.kind === 'error') return item.message;
  if (item.kind === 'tool') return `${item.name} ${item.output ?? ''}`;
  return '';
}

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
  const send = useSessionStore((s) => s.send);
  const rewindTo = useSessionStore((s) => s.rewindTo);
  const { data } = useClis();
  const [candidateFolder, setCandidateFolder] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findIndex, setFindIndex] = useState(0);
  const { scrollRef, contentRef, atEnd, onScroll, toEnd } = useAutoScroll(session.localId);
  const cliName = data?.find((c) => c.id === session.cliId)?.displayName ?? session.cliId;
  const isGtaVi = isGtaViTheme(useResolvedTheme());
  const { localId, cwd } = session;

  const blocks = useMemo(() => groupChatItems(session.items), [session.items]);
  const findMatches = useMemo(() => {
    const q = findQuery.trim().toLowerCase();
    if (!q) return [];
    return session.items
      .filter((item) => itemText(item).toLowerCase().includes(q))
      .map((item) => item.id);
  }, [findQuery, session.items]);
  const activeMatchId = findMatches.length > 0 ? findMatches[findIndex % findMatches.length] : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!activeMatchId || !scrollRef.current) return;
    const el = scrollRef.current.querySelector(`[data-item-id="${CSS.escape(activeMatchId)}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeMatchId, scrollRef]);

  const forkFrom = (itemId: string): void => {
    const idx = session.items.findIndex((i) => i.id === itemId);
    if (idx < 0) return;
    const slice = session.items.slice(0, idx + 1);
    const brief = buildHandoffBrief(slice, cliName, session.cwd);
    void start(session.cliId, session.cwd, session.permissionMode ?? undefined).then(() => {
      const id = useSessionStore.getState().activeId;
      if (id) void send(id, t('handoff.shown', { from: cliName }), brief);
    });
  };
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
        <Button
          variant="ghost"
          iconOnly
          aria-label={t('session.find.label')}
          title={t('session.find.label')}
          onClick={() => setFindOpen((o) => !o)}
        >
          <Search size={15} strokeWidth={1.75} aria-hidden="true" />
        </Button>
        <OrchestratorButton session={session} />
        <HandoffButton session={session} cliName={cliName} />
        <NewAgentButton cwd={session.cwd} />
      </header>
      {findOpen && (
        <FindBar
          query={findQuery}
          matchCount={findMatches.length}
          activeIndex={findMatches.length > 0 ? findIndex % findMatches.length : 0}
          onQueryChange={(v) => {
            setFindQuery(v);
            setFindIndex(0);
          }}
          onStep={(delta) =>
            setFindIndex((i) =>
              findMatches.length > 0 ? (i + delta + findMatches.length) % findMatches.length : 0,
            )
          }
          onClose={() => {
            setFindOpen(false);
            setFindQuery('');
          }}
        />
      )}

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
            {blocks.map((block) => {
              if (block.kind === 'tool-group') {
                return <ToolGroup key={block.id} items={block.items} />;
              }
              const item = block.item;
              const matchAttr =
                activeMatchId === item.id ? { 'data-find-active': 'true' } : undefined;
              switch (item.kind) {
                case 'user':
                  return (
                    <div
                      key={item.id}
                      data-item-id={item.id}
                      {...matchAttr}
                      className={styles.user}
                    >
                      {item.text}
                      {item.images?.map((image, index) => (
                        <img
                          key={index}
                          className={styles.chatImage}
                          src={`data:${image.mimeType};base64,${image.data}`}
                          alt={t('session.image')}
                        />
                      ))}
                      {!session.busy && (
                        <div className={styles.userActions}>
                          <button
                            type="button"
                            className={styles.userAction}
                            title={t('session.rewind')}
                            aria-label={t('session.rewind')}
                            onClick={() => rewindTo(session.localId, item.id)}
                          >
                            <RotateCcw size={12} />
                          </button>
                          <button
                            type="button"
                            className={styles.userAction}
                            title={t('session.fork')}
                            aria-label={t('session.fork')}
                            onClick={() => forkFrom(item.id)}
                          >
                            <GitFork size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                case 'assistant':
                  return (
                    <div
                      key={item.id}
                      data-item-id={item.id}
                      {...matchAttr}
                      className={styles.assistant}
                    >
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
                    <p
                      key={item.id}
                      data-item-id={item.id}
                      {...matchAttr}
                      className={styles.error}
                      role="alert"
                    >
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
