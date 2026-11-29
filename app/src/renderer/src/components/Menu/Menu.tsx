import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { useOverlay } from '../overlay/overlay';
import styles from './Menu.module.css';

export interface MenuEntry {
  id: string;
  label: string;
  /** Muted text on the right (version, shortcut, reason). */
  hint?: ReactNode;
  /** Second line under the label. */
  description?: string;
  /** Marks the current choice with a check. */
  selected?: boolean;
  disabled?: boolean;
  onSelect(): void;
}

interface MenuProps {
  entries: MenuEntry[];
  label: string;
  onClose(): void;
  /** Placeholder of a filter field shown above the list. */
  searchPlaceholder?: string;
  /** Digit keys 1-9 pick the matching row (the row's position). */
  numbered?: boolean;
}

/** Floating list. Closes on Escape, outside click, or after a selection. */
export function Menu({ entries, label, onClose, searchPlaceholder, numbered }: MenuProps) {
  useOverlay();
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const shown = query
    ? entries.filter((e) => e.label.toLowerCase().includes(query.trim().toLowerCase()))
    : entries;

  const latest = useRef({ entries, numbered });
  latest.current = { entries, numbered };

  useEffect(() => {
    ref.current
      ?.querySelector<HTMLElement>(searchPlaceholder ? 'input' : 'button:not(:disabled)')
      ?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
      const { entries: all, numbered: on } = latest.current;
      if (on && /^[1-9]$/.test(e.key) && !(e.target instanceof HTMLInputElement)) {
        const entry = all[Number(e.key) - 1];
        if (entry && !entry.disabled) {
          entry.onSelect();
          onClose();
        }
      }
    };
    const onPointer = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [onClose]);

  return (
    <div ref={ref} className={styles.menu} role="menu" aria-label={label}>
      {searchPlaceholder && (
        <input
          type="search"
          className={styles.search}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      <div className={styles.list}>
        {shown.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role={entry.selected === undefined ? 'menuitem' : 'menuitemradio'}
            aria-checked={entry.selected}
            className={styles.item}
            disabled={entry.disabled}
            onClick={() => {
              entry.onSelect();
              onClose();
            }}
          >
            <span className={styles.label}>
              {entry.label}
              {entry.description && <span className={styles.desc}>{entry.description}</span>}
            </span>
            {entry.hint && <span className={styles.hint}>{entry.hint}</span>}
            {entry.selected && <Check size={14} strokeWidth={2} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}
