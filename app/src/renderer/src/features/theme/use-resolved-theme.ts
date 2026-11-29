import { useEffect, useState } from 'react';
import type { ResolvedTheme } from './resolve-theme';

function readTheme(): ResolvedTheme {
  const value = document.documentElement.dataset['theme'];
  if (value === 'light' || value === 'gta-vi-light' || value === 'gta-vi-dark') return value;
  if (value === 'gta-vi') return 'gta-vi-dark';
  return 'dark';
}

/** Subscribes to `<html data-theme>` and returns the currently active resolved theme. */
export function useResolvedTheme(): ResolvedTheme {
  const [theme, setTheme] = useState<ResolvedTheme>(readTheme);

  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(readTheme()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  return theme;
}
