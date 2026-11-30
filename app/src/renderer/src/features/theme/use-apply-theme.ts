import { useEffect } from 'react';
import { resolveTheme } from './resolve-theme';
import { useThemeStore } from './theme.store';

/** Keeps `<html data-theme>` in sync with the chosen mode and the OS setting. */
export function useApplyTheme(): void {
  const mode = useThemeStore((s) => s.mode);
  const preset = useThemeStore((s) => s.preset);

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset['theme'] = resolveTheme(mode, query.matches, preset);
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [mode, preset]);
}
