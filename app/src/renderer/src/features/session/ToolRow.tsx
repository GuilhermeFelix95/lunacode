import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { toolTarget } from './session-state';
import type { ChatItem } from './session.reducer';
import { hostOf, parseSearchResults } from './web-search';
import styles from './ToolRow.module.css';

type ToolItem = Extract<ChatItem, { kind: 'tool' }>;

/** One line per tool call; click to expand the input and output. */
export function ToolRow({ item }: { item: ToolItem }) {
  const [open, setOpen] = useState(false);
  const target = toolTarget(item.input);
  const search = item.name === 'WebSearch' && item.output ? parseSearchResults(item.output) : null;

  return (
    <div>
      <button
        type="button"
        className={styles.row}
        data-error={item.isError || undefined}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronRight className={styles.chevron} size={12} strokeWidth={2} aria-hidden="true" />
        <b className={styles.name}>{item.name}</b>
        <span className={styles.target}>{target}</span>
      </button>
      {open && (
        <div className={styles.detail}>
          {search ? (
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
