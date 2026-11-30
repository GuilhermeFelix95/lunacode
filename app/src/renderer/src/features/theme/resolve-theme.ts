export type ThemeMode = 'system' | 'light' | 'dark';
export type ThemePreset = 'luna' | 'gta-vi';
export type ResolvedTheme = 'light' | 'dark' | 'gta-vi-light' | 'gta-vi-dark';

export function isGtaViTheme(theme: ResolvedTheme | string | undefined): boolean {
  return theme === 'gta-vi-light' || theme === 'gta-vi-dark' || theme === 'gta-vi';
}

export function resolveTheme(
  mode: ThemeMode,
  systemPrefersDark: boolean,
  preset: ThemePreset = 'luna',
): ResolvedTheme {
  const dark = mode === 'dark' || (mode === 'system' && systemPrefersDark);
  if (preset === 'gta-vi') return dark ? 'gta-vi-dark' : 'gta-vi-light';
  return dark ? 'dark' : 'light';
}
