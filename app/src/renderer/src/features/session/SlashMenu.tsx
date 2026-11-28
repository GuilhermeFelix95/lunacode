import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { CommandInfo } from '@luna/shared';
import styles from './SlashMenu.module.css';

/** Commands and skills the CLI offers, opened by typing `/`. Keys are handled by the composer. */
export function SlashMenu({
  commands,
  index,
  onPick,
}: {
  commands: CommandInfo[];
  index: number;
  onPick(command: CommandInfo): void;
}) {
  const { t } = useTranslation();
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  return (
    <div className={styles.menu} role="listbox" aria-label={t('slash.title')}>
      {commands.map((c, i) => (
        <button
          key={`${c.origin}:${c.name}`}
          ref={i === index ? active : undefined}
          type="button"
          role="option"
          aria-selected={i === index}
          className={styles.item}
          data-active={i === index || undefined}
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(c);
          }}
        >
          <span className={styles.name}>
            {c.insert.trim()}
            {c.argumentHint && <small> {c.argumentHint}</small>}
          </span>
          <span className={styles.desc}>{c.description}</span>
          <span className={styles.badge}>{t(`slash.origin.${c.origin}`)}</span>
        </button>
      ))}
    </div>
  );
}
