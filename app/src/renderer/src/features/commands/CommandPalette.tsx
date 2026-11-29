import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Kbd } from '../../components/Kbd/Kbd';
import { useOverlay } from '../../components/overlay/overlay';
import { luna } from '../../ipc/luna';
import { usePluginContributions } from '../plugins/use-plugin-contributions';
import { useCommandPaletteStore } from './command-palette.store';
import styles from './CommandPalette.module.css';

/** Ctrl K opens a search box over the commands that running plugins offer. */
export function CommandPalette() {
  const open = useCommandPaletteStore((s) => s.open);
  const setOpen = useCommandPaletteStore((s) => s.setOpen);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useCommandPaletteStore.getState().open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  return open ? <PaletteDialog onClose={() => setOpen(false)} /> : null;
}

function PaletteDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  useOverlay();
  const { data } = usePluginContributions();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.commands ?? []).filter((c) => c.title.toLowerCase().includes(q));
  }, [data, query]);
  const active = Math.min(index, Math.max(matches.length - 1, 0));

  function run(i: number): void {
    const command = matches[i];
    if (!command) return;
    onClose();
    void luna.plugins.runCommand(command.pluginId, command.id);
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'Enter') run(active);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setIndex(matches.length ? (active + step + matches.length) % matches.length : 0);
    }
  }

  return (
    <div className={styles.backdrop} onMouseDown={onClose}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={t('commands.title')}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <input
          ref={input}
          className={styles.input}
          value={query}
          placeholder={t('commands.placeholder')}
          aria-label={t('commands.placeholder')}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          spellCheck={false}
        />
        {matches.length === 0 ? (
          <p className={styles.empty}>
            {t(data?.commands.length ? 'commands.noMatch' : 'commands.none')}
          </p>
        ) : (
          <ul className={styles.list} role="listbox">
            {matches.map((c, i) => (
              <li
                key={`${c.pluginId}:${c.id}`}
                role="option"
                aria-selected={i === active}
                className={styles.item}
                data-active={i === active}
                onMouseMove={() => setIndex(i)}
                onClick={() => run(i)}
              >
                <span className={styles.title}>{c.title}</span>
                <span className={styles.plugin}>{c.pluginId}</span>
                {c.keybinding && <Kbd>{c.keybinding}</Kbd>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
