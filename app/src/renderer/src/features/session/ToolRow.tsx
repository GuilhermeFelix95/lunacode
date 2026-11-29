import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { Diff } from '../../components/Diff/Diff';
import { fileChangesFromRequest } from './diff';
import { toolTarget } from './session-state';
import type { ChatItem } from './session.reducer';
import { hostOf, parseSearchResults } from './web-search';
import styles from './ToolRow.module.css';

type ToolItem = Extract<ChatItem, { kind: 'tool' }>;

/** One line per tool call; click to expand the input and output. */
export function ToolRow({ item }: { item: ToolItem }) {
  const { t } = useTranslation();
  const change = fileChangesFromRequest(item.name, item.input)?.[0] ?? null;
  // A file edit shows its diff right away, as the CLI does.
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? change !== null;
  const target = toolTarget(item.input);
  const search = item.name === 'WebSearch' && item.output ? parseSearchResults(item.output) : null;

  return (
    <div>
      <button
        type="button"
        className={styles.row}
        data-error={item.isError || undefined}
        aria-expanded={open}
        onClick={() => setToggled(!open)}
      >
        <ChevronRight className={styles.chevron} size={12} strokeWidth={2} aria-hidden="true" />
        <b className={styles.name}>{item.name}</b>
        <span className={styles.target}>{target}</span>
        {change && (
          <span className={styles.counts}>
            <span data-type="add">+{change.added}</span>
            <span data-type="del">−{change.removed}</span>
          </span>
        )}
      </button>
      {open && (
        <div className={styles.detail}>
          {change ? (
            <>
              <Diff
                hunks={change.hunks}
                hunkLabel={(n, total) => t('session.permission.hunk', { n: n + 1, total })}
                maxHeight={320}
              />
              {item.isError && item.output && <pre>{item.output}</pre>}
            </>
          ) : search ? (
            <>
              <ul className={styles.links}>
                {search.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noreferrer" title={l.url}>
                      {l.title}
                    </a>
                    <span>{hostOf(l.url)}</span>
                  </li>
                ))}
              </ul>
              {search.text && <pre>{search.text}</pre>}
            </>
          ) : (
            <>
              <pre>{JSON.stringify(item.input, null, 2)}</pre>
              {item.output !== undefined && <pre>{item.output}</pre>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
