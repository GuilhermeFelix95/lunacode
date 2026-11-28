import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText } from 'lucide-react';
import type { PermissionDecision, PermissionRequest } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { Diff } from '../../components/Diff/Diff';
import { Kbd } from '../../components/Kbd/Kbd';
import { fileChangesFromRequest, LARGE_DIFF_LINES, splitPath, type FileChange } from './diff';
import { parseQuestions, QuestionCard } from './QuestionCard';
import { toolTarget } from './session-state';
import { useSessionStore } from './session.store';
import styles from './ApprovalCard.module.css';

const PREVIEW_LINES = 9;
const FULL_MAX_HEIGHT = 230;

type Phase = 'idle' | 'sending' | 'failed';

export function Counts({ change }: { change: FileChange }) {
  return (
    <span className={styles.counts}>
      <span className={styles.added}>+{change.added}</span>
      <span className={styles.removed}>−{change.removed}</span>
    </span>
  );
}

/** Inline approval. Enter allows and Escape denies, only while the card has focus. */
export function ApprovalCard(props: { localId: string; request: PermissionRequest }) {
  const questions =
    props.request.toolName === 'AskUserQuestion' ? parseQuestions(props.request.input) : null;
  return questions ? (
    <QuestionCard localId={props.localId} request={props.request} questions={questions} />
  ) : (
    <PermissionCard {...props} />
  );
}

function PermissionCard({ localId, request }: { localId: string; request: PermissionRequest }) {
  const { t } = useTranslation();
  const respond = useSessionStore((s) => s.respond);
  const [phase, setPhase] = useState<Phase>('idle');
  const [expanded, setExpanded] = useState(false);
  const [forceLarge, setForceLarge] = useState(false);

  const change = fileChangesFromRequest(request.toolName, request.input)?.[0] ?? null;
  const target = toolTarget(request.input) || JSON.stringify(request.input, null, 2);
  const busy = phase === 'sending';
  const failed = phase === 'failed';

  const answer = (decision: PermissionDecision): void => {
    if (busy) return;
    setPhase('sending');
    respond(localId, request.id, decision).catch(() => setPhase('failed'));
  };
  const allow = (): void => answer({ behavior: 'allow' });
  const deny = (): void => answer({ behavior: 'deny' });
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter') allow();
    if (e.key === 'Escape') deny();
  };

  const changedLines = change ? change.added + change.removed : 0;
  const tooLarge = changedLines > LARGE_DIFF_LINES && !forceLarge;
  const first = change?.hunks[0];
  const previewHunks = first ? [{ lines: first.lines.slice(0, PREVIEW_LINES) }] : [];
  const hasMore =
    !!change && (change.hunks.length > 1 || (first?.lines.length ?? 0) > PREVIEW_LINES);
  const [dir, file] = change ? splitPath(change.path) : ['', ''];

  return (
    <div
      className={styles.card}
      role="alertdialog"
      tabIndex={0}
      aria-label={t('session.permission.title')}
      onKeyDown={onKeyDown}
    >
      <strong className={styles.title}>
        {request.title ?? t('session.permission.wants', { tool: request.toolName })}
      </strong>

      {change ? (
        <div className={styles.file}>
          <div className={styles.fileRow}>
            <FileText size={14} strokeWidth={1.75} aria-hidden="true" />
            <span className={styles.path} title={change.path}>
              <bdi>
                {dir}
                <b>{file}</b>
              </bdi>
            </span>
            <Counts change={change} />
          </div>
          {tooLarge ? (
            <div className={styles.plain}>
              {t('session.permission.tooLarge', { count: changedLines })}{' '}
              <button type="button" className={styles.link} onClick={() => setForceLarge(true)}>
                {t('session.permission.showAll')}
              </button>
            </div>
          ) : (
            <>
              <Diff
                hunks={expanded ? change.hunks : previewHunks}
                hunkLabel={(n, total) => t('session.permission.hunk', { n: n + 1, total })}
                {...(expanded && { maxHeight: FULL_MAX_HEIGHT })}
              />
              {hasMore && (
                <div className={styles.more}>
                  <span>
                    {expanded
                      ? ''
                      : t('session.permission.hunksFirst', { count: change.hunks.length })}
                  </span>
                  <button
                    type="button"
                    className={styles.link}
                    aria-expanded={expanded}
                    onClick={() => setExpanded((v) => !v)}
                  >
                    {expanded ? t('session.permission.hideFull') : t('session.permission.showFull')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <pre className={styles.target}>{target}</pre>
      )}

      {failed && (
        <p className={styles.failed} role="alert">
          <b>{t('session.permission.failedTitle')}</b> {t('session.permission.failedBody')}
        </p>
      )}

      <div className={styles.actions}>
        <Button variant="primary" loading={busy} disabled={busy} onClick={allow}>
          {busy
            ? t('session.permission.applying')
            : failed
              ? t('session.permission.tryAgain')
              : t('session.permission.allow')}
        </Button>
        {request.canAlwaysAllow && !failed && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => answer({ behavior: 'allow', alwaysAllow: true })}
          >
            {t('session.permission.alwaysAllow')}
          </Button>
        )}
        <Button variant="ghost" disabled={busy} onClick={deny}>
          {t('session.permission.deny')}
        </Button>
        {!busy && (
          <span className={styles.hint}>
            <Kbd>Enter</Kbd> {t('session.permission.hint')} <Kbd>Esc</Kbd>{' '}
            {t('session.permission.hintDeny')}
          </span>
        )}
      </div>
    </div>
  );
}
