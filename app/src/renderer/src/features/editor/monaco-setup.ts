import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/basic-languages/monaco.contribution';
import editorWorker from 'monaco-editor/editor/editor.worker?worker';
import { loader } from '@monaco-editor/react';

// Only the base worker is bundled: syntax colours work without language workers,
// and Luna does not ship language services (the CLIs own the code intelligence).
self.MonacoEnvironment = { getWorker: () => new editorWorker() };
loader.config({ monaco });

const css = (name: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Defines a Monaco theme from the current design tokens and returns its name. */
export function applyLunaTheme(dark: boolean): string {
  const name = dark ? 'luna-dark' : 'luna-light';
  monaco.editor.defineTheme(name, {
    base: dark ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': css('--color-surface'),
      'editorGutter.background': css('--color-surface'),
      'editor.lineHighlightBackground': css('--color-tint-hover-soft'),
      'editorLineNumber.foreground': css('--color-text-disabled'),
      'editorLineNumber.activeForeground': css('--color-text-muted'),
    },
  });
  return name;
}
