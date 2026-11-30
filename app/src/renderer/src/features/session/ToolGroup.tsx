import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { fileChangesFromRequest } from './diff';
import type { ChatItem } from './session.reducer';
import { ToolRow } from './ToolRow';
import styles from './ToolGroup.module.css';

type ToolItem = Extract<ChatItem, { kind: 'tool' }>;

/** Collapsible summary for 2+ consecutive tool calls, showing total diff counts and errors. */
export function ToolGroup({ items }: { items: ToolItem[] }) {
  const { t } = useTranslation();
  const hasError = items.some((i) => i.isError);
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? hasError;

  let added = 0;
  let removed = 0;
  let editedFiles = 0;
  for (const item of items) {
    const change = fileChangesFromRequest(item.name, item.input)?.[0];
    if (change) {
      editedFiles += 1;
      added += change.added;
      removed += change.removed;
    }
  }

  return (
    <div className={styles.group}>
      <button
        type="button"
        className={styles.summary}
        aria-expanded={open}
        onClick={() => setToggled(!open)}
      >
        <ChevronRight className={styles.chevron} size={13} strokeWidth={2} aria-hidden="true" />
        <span>{t('session.toolGroup.steps', { count: items.length })}</span>
        {editedFiles > 0 && (
          <span className={styles.meta}>
            · {t('session.toolGroup.files', { count: editedFiles })}
          </span>
        )}
        {hasError && <span className={styles.errorBadge}>{t('session.toolGroup.error')}</span>}
        {(added > 0 || removed > 0) && (
          <span className={styles.counts}>
            <span data-type="add">+{added}</span>
            <span data-type="del">−{removed}</span>
          </span>
        )}
      </button>
      {open && (
        <div className={styles.list}>
          {items.map((item) => (
            <ToolRow key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
