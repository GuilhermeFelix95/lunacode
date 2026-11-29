import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Monitor, Moon, Sparkles, Sun } from 'lucide-react';
import { Menu, type MenuEntry } from '../../components/Menu/Menu';
import { usePluginThemeStore } from './plugin-theme.store';
import { isGtaViTheme, type ThemeMode } from './resolve-theme';
import { useThemeStore } from './theme.store';
import styles from './ThemeToggle.module.css';

const MODES: ThemeMode[] = ['system', 'light', 'dark', 'gta-vi-light', 'gta-vi-dark'];

function ModeIcon({ mode }: { mode: ThemeMode }) {
  if (mode === 'light') return <Sun size={12} strokeWidth={2} aria-hidden="true" />;
  if (mode === 'dark') return <Moon size={12} strokeWidth={2} aria-hidden="true" />;
  if (isGtaViTheme(mode)) return <Sparkles size={12} strokeWidth={2} aria-hidden="true" />;
  return <Monitor size={12} strokeWidth={2} aria-hidden="true" />;
}

interface ThemeToggleProps {
  placement?: 'up' | 'down';
}

export function ThemeToggle({ placement = 'up' }: ThemeToggleProps) {
  const { t } = useTranslation();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const selectPlugin = usePluginThemeStore((s) => s.select);
  const [open, setOpen] = useState(false);

  // Migrate legacy 'gta-vi' persisted value seamlessly.
  const activeMode: ThemeMode = (mode as string) === 'gta-vi' ? 'gta-vi-dark' : mode;

  const entries: MenuEntry[] = MODES.map((m) => ({
    id: m,
    label: t(`theme.${m}`),
    selected: activeMode === m,
    onSelect: () => {
      if (isGtaViTheme(m)) selectPlugin(null);
      setMode(m);
    },
  }));

  return (
    <span className={styles.wrap}>
      <button
        type="button"
        className={styles.trigger}
        data-gta={isGtaViTheme(activeMode) || undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('theme.label')}
        title={t('theme.label')}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => setOpen((o) => !o)}
      >
        <ModeIcon mode={activeMode} />
        <span>{t(`theme.${activeMode}`)}</span>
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
