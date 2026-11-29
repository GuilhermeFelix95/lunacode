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

const GTA_VI_LIGHT_RULES: monaco.editor.ITokenThemeRule[] = [
  { token: 'comment', foreground: '8a6ca3', fontStyle: 'italic' },
  { token: 'keyword', foreground: 'd91b74', fontStyle: 'bold' },
  { token: 'string', foreground: 'b36606' },
  { token: 'number', foreground: 'c2410c' },
  { token: 'type', foreground: '9333ea' },
  { token: 'function', foreground: '0e7490' },
  { token: 'variable', foreground: '241036' },
  { token: 'operator', foreground: 'e61e7c' },
];

/** Defines a Monaco theme from the current design tokens and returns its name. */
export function applyLunaTheme(theme: ResolvedTheme): string {
  const name = `luna-${theme}`;
  const isLight = theme === 'light' || theme === 'gta-vi-light';
  const isGtaViDark = theme === 'gta-vi-dark';
  const isGtaViLight = theme === 'gta-vi-light';
  monaco.editor.defineTheme(name, {
    base: isLight ? 'vs' : 'vs-dark',
    inherit: true,
    rules: isGtaViDark ? GTA_VI_RULES : isGtaViLight ? GTA_VI_LIGHT_RULES : [],
    colors: {
      'editor.background': isGtaViDark
        ? '#120820'
        : isGtaViLight
          ? '#faf4ff'
          : css('--color-surface'),
      'editorGutter.background': isGtaViDark
        ? '#120820'
        : isGtaViLight
          ? '#faf4ff'
          : css('--color-surface'),
      'editor.lineHighlightBackground': isGtaViDark
        ? '#ff2e971a'
        : isGtaViLight
          ? '#e61e7c14'
          : css('--color-tint-hover-soft'),
      'editor.selectionBackground': isGtaViDark
        ? '#ff2e9738'
        : isGtaViLight
          ? '#e61e7c2b'
          : '#264f78',
      'editorLineNumber.foreground': css('--color-text-disabled'),
      'editorLineNumber.activeForeground':
        isGtaViDark || isGtaViLight ? css('--color-accent') : css('--color-text-muted'),
    },
  });
  return name;
}
