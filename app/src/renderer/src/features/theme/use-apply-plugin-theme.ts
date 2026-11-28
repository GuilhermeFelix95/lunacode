import { useEffect } from 'react';
import type { PluginTheme } from '@luna/shared';
import { usePluginContributions } from '../plugins/use-plugin-contributions';
import { themeKey, usePluginThemeStore } from './plugin-theme.store';

const MARK = 'data-luna-plugin-theme';

function block(scheme: 'light' | 'dark', tokens: Record<string, string>): string {
  const rules = Object.entries(tokens).map(([name, value]) => `${name}:${value}`);
  // `html:root[...]` outranks the base token rules, so colours need no plugin CSS file.
  return rules.length ? `html:root[data-theme='${scheme}']{${rules.join(';')}}` : '';
}

function clear(): void {
  document.head.querySelectorAll(`[${MARK}]`).forEach((el) => el.remove());
}

function apply(theme: PluginTheme): void {
  clear();
  const css = block('light', theme.tokens.light) + block('dark', theme.tokens.dark);
  if (css) {
    const style = document.createElement('style');
    style.setAttribute(MARK, '');
    style.textContent = css;
    document.head.append(style);
  }
  for (const href of theme.css) {
    const link = document.createElement('link');
    link.setAttribute(MARK, '');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.append(link);
  }
}

/** Applies the selected plugin theme; falls back to the Luna default when it is no longer active. */
export function useApplyPluginTheme(): void {
  const selected = usePluginThemeStore((s) => s.selected);
  const { data } = usePluginContributions();
  const theme = data?.themes.find((t) => themeKey(t.pluginId, t.id) === selected);

  useEffect(() => {
    if (theme) apply(theme);
    else clear();
    return clear;
  }, [theme]);
}
