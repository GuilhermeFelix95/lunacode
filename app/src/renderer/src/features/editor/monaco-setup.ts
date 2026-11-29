import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/basic-languages/monaco.contribution';
import editorWorker from 'monaco-editor/editor/editor.worker?worker';
import { loader } from '@monaco-editor/react';

import type { ResolvedTheme } from '../theme/resolve-theme';

// Only the base worker is bundled: syntax colours work without language workers,
// and Luna does not ship language services (the CLIs own the code intelligence).
self.MonacoEnvironment = { getWorker: () => new editorWorker() };
loader.config({ monaco });

const css = (name: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const GTA_VI_RULES: monaco.editor.ITokenThemeRule[] = [
  { token: 'comment', foreground: '7e5a9b', fontStyle: 'italic' },
  { token: 'keyword', foreground: 'ff44a6', fontStyle: 'bold' },
  { token: 'string', foreground: 'ffd166' },
  { token: 'number', foreground: 'ffb86c' },
  { token: 'type', foreground: 'ff79c6' },
  { token: 'function', foreground: '7df9ff' },
  { token: 'variable', foreground: 'f7eefc' },
  { token: 'operator', foreground: 'ff6ec7' },
];

/** Defines a Monaco theme from the current design tokens and returns its name. */
export function applyLunaTheme(theme: ResolvedTheme): string {
  const name = `luna-${theme}`;
  const isLight = theme === 'light';
  const isGtaVi = theme === 'gta-vi';
  monaco.editor.defineTheme(name, {
    base: isLight ? 'vs' : 'vs-dark',
    inherit: true,
    rules: isGtaVi ? GTA_VI_RULES : [],
    colors: {
      'editor.background': isGtaVi ? '#120820' : css('--color-surface'),
      'editorGutter.background': isGtaVi ? '#120820' : css('--color-surface'),
      'editor.lineHighlightBackground': isGtaVi ? '#ff2e971a' : css('--color-tint-hover-soft'),
      'editor.selectionBackground': isGtaVi ? '#ff2e9738' : '#264f78',
      'editorLineNumber.foreground': css('--color-text-disabled'),
      'editorLineNumber.activeForeground': isGtaVi ? '#ff44a6' : css('--color-text-muted'),
    },
  });
  return name;
}
