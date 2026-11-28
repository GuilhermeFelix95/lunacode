import { useEffect } from 'react';
import { resolveTheme } from './resolve-theme';
import { useThemeStore } from './theme.store';

/** Keeps `<html data-theme>` in sync with the chosen mode and the OS setting. */
export function useApplyTheme(): void {
  const mode = useThemeStore((s) => s.mode);

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset['theme'] = resolveTheme(mode, query.matches);
    };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [mode]);
}
