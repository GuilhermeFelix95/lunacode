import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { Diff } from '../../components/Diff/Diff';
import { Counts } from './ApprovalCard';
import { fileChangesFromRequest } from './diff';
import { toolTarget } from './session-state';
import type { ChatItem } from './session.reducer';
import styles from './DecisionRow.module.css';

type DecisionItem = Extract<ChatItem, { kind: 'decision' }>;

/** A permission request after it was answered: one line, click to reread the diff. */
export function DecisionRow({ item }: { item: DecisionItem }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { request, outcome, result } = item;
  const failed = outcome === 'allowed' && result?.isError === true;
  const change = fileChangesFromRequest(request.toolName, request.input)?.[0] ?? null;
  const target = change?.path ?? toolTarget(request.input);

  return (
    <div>
      <button
        type="button"
        className={styles.row}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronRight className={styles.chevron} size={14} strokeWidth={1.75} aria-hidden="true" />
        <span className={styles.name}>{request.toolName}</span>
        <span className={styles.target} title={target}>
          <bdi>{target}</bdi>
        </span>
        {change && <Counts change={change} />}
        <span className={styles.state} data-outcome={failed ? 'failed' : outcome}>
          <span className={styles.dot} aria-hidden="true" />
          {failed
            ? t('session.permission.outcome.failed')
            : t(`session.permission.outcome.${outcome}`)}
        </span>
      </button>
      {open && failed && result && (
        <p className={styles.error} role="alert">
          {result.output}
        </p>
      )}
      {open && !change && !failed && outcome === 'allowed' && (
        <div className={styles.detail}>
          <pre>{JSON.stringify(request.input, null, 2)}</pre>
          {result?.output ? <pre>{result.output}</pre> : null}
        </div>
      )}
      {open && change && (
        <div className={styles.diff}>
          <Diff
            hunks={change.hunks}
            hunkLabel={(n, total) => t('session.permission.hunk', { n: n + 1, total })}
            maxHeight={230}
          />
        </div>
      )}
    </div>
  );
}
