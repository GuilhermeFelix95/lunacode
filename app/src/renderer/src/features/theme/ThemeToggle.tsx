import { useTranslation } from 'react-i18next';
import type { ThemeMode } from './resolve-theme';
import { useThemeStore } from './theme.store';
import styles from './ThemeToggle.module.css';

const MODES: ThemeMode[] = ['system', 'light', 'dark'];

export function ThemeToggle() {
  const { t } = useTranslation();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const options = mode === 'gta-vi' ? [...MODES, 'gta-vi' as const] : MODES;

  return (
    <label className={styles.root}>
      <select
        value={mode}
        aria-label={t('theme.label')}
        onChange={(e) => setMode(e.target.value as ThemeMode)}
      >
        {options.map((m) => (
          <option key={m} value={m}>
            {t(`theme.${m}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
