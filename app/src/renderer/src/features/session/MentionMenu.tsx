import { FileText, Folder } from 'lucide-react';
import type { FileEntry } from '@luna/shared';
import styles from './SlashMenu.module.css';

export function MentionMenu({
  entries,
  dir,
  index,
  onPick,
}: {
  entries: FileEntry[];
  dir: string;
  index: number;
  onPick(relativePath: string): void;
}) {
  if (entries.length === 0) return null;
  return (
    <ul className={styles.menu} role="listbox">
      {entries.map((entry, i) => {
        const path = dir ? `${dir}/${entry.name}` : entry.name;
        const insert = entry.kind === 'dir' ? `${path}/` : path;
        return (
          <li key={path} role="option" aria-selected={i === index}>
            <button
              type="button"
              className={styles.item}
              data-active={i === index || undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                onPick(insert);
              }}
            >
              <span className={styles.name}>
                {entry.kind === 'dir' ? <Folder size={13} /> : <FileText size={13} />} {path}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
