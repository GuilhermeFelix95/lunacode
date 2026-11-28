import { useEffect, useRef, type ReactNode } from 'react';
import styles from './Menu.module.css';

export interface MenuEntry {
  id: string;
  label: string;
  /** Muted text on the right (version, shortcut, reason). */
  hint?: ReactNode;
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
          role="menuitem"
          className={styles.item}
          disabled={entry.disabled}
          onClick={() => {
            entry.onSelect();
            onClose();
          }}
        >
          <span className={styles.label}>{entry.label}</span>
          {entry.hint && <span className={styles.hint}>{entry.hint}</span>}
        </button>
      ))}
    </div>
  );
}
