import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Monitor, Moon, Sun } from 'lucide-react';
import { Menu, type MenuEntry } from '../../components/Menu/Menu';
import type { ThemeMode } from './resolve-theme';
import { useThemeStore } from './theme.store';
import styles from './ThemeToggle.module.css';

const MODES: ThemeMode[] = ['system', 'light', 'dark'];

function ModeIcon({ mode }: { mode: ThemeMode }) {
  if (mode === 'light') return <Sun size={12} strokeWidth={2} aria-hidden="true" />;
  if (mode === 'dark') return <Moon size={12} strokeWidth={2} aria-hidden="true" />;
  return <Monitor size={12} strokeWidth={2} aria-hidden="true" />;
}

interface ThemeToggleProps {
  placement?: 'up' | 'down';
}

export function ThemeToggle({ placement = 'up' }: ThemeToggleProps) {
  const { t } = useTranslation();
  const mode = useThemeStore((s) => s.mode);
  const preset = useThemeStore((s) => s.preset);
  const setMode = useThemeStore((s) => s.setMode);
  const [open, setOpen] = useState(false);

  const entries: MenuEntry[] = MODES.map((m) => ({
    id: m,
    label: t(`theme.${m}`),
    selected: mode === m,
    onSelect: () => setMode(m),
  }));

  return (
    <span className={styles.wrap}>
      <button
        type="button"
        className={styles.trigger}
        data-gta={preset === 'gta-vi' || undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('theme.label')}
        title={t('theme.label')}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => setOpen((o) => !o)}
      >
        <ModeIcon mode={mode} />
        <span>{t(`theme.${mode}`)}</span>
        <ChevronDown size={11} strokeWidth={2} className={styles.chevron} aria-hidden="true" />
      </button>
      {open && (
        <div className={placement === 'down' ? styles.popupDown : styles.popupUp}>
          <Menu entries={entries} label={t('theme.label')} onClose={() => setOpen(false)} />
        </div>
      )}
    </span>
  );
}
