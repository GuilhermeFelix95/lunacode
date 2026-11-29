export type ThemeMode = 'system' | 'light' | 'dark' | 'gta-vi';
export type ResolvedTheme = 'light' | 'dark' | 'gta-vi';

export function resolveTheme(mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme {
  if (mode === 'system') return systemPrefersDark ? 'dark' : 'light';
  return mode;
}
