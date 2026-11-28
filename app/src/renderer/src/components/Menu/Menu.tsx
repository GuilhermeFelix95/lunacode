import { useEffect, useRef, type ReactNode } from 'react';
import { Check } from 'lucide-react';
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
}

/** Floating list. Closes on Escape, outside click, or after a selection. */
export function Menu({ entries, label, onClose }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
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
      {entries.map((entry) => (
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
  );
}
