export type ThemeMode = 'system' | 'light' | 'dark' | 'gta-vi-light' | 'gta-vi-dark';
export type ResolvedTheme = 'light' | 'dark' | 'gta-vi-light' | 'gta-vi-dark';

export function isGtaViTheme(theme: ResolvedTheme | string | undefined): boolean {
  return theme === 'gta-vi-light' || theme === 'gta-vi-dark' || theme === 'gta-vi';
}

export function resolveTheme(
  mode: ThemeMode | 'gta-vi',
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (mode === 'gta-vi') return 'gta-vi-dark';
  if (mode === 'system') return systemPrefersDark ? 'dark' : 'light';
  return mode;
}
