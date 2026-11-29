import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Terminal, type ITheme } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { luna } from '../../ipc/luna';

interface Entry {
  term: Terminal;
  fit: FitAddon;
  host: HTMLDivElement;
  opened: boolean;
}

/**
 * xterm instances outlive the React tree: switching panel tab or project only
 * detaches a terminal's element, so its shell and scrollback keep running.
 */
const entries = new Map<string, Entry>();
/** Output that arrived before its terminal was registered (create is async). */
const pending = new Map<string, string[]>();

const ANSI_DARK = {
  black: '#3b3d45',
  red: '#ef6b66',
  green: '#5fc08f',
  yellow: '#e0a84a',
  blue: '#86a0ff',
  magenta: '#c792ea',
  cyan: '#56c8d8',
  white: '#d4d5da',
  brightBlack: '#6b6e79',
  brightRed: '#ff8a85',
  brightGreen: '#7fd9a9',
  brightYellow: '#f2c46b',
  brightBlue: '#a5b9ff',
  brightMagenta: '#dcb0f5',
  brightCyan: '#7ddde9',
  brightWhite: '#ffffff',
};

const ANSI_LIGHT = {
  black: '#15161a',
  red: '#c93b36',
  green: '#1f8a56',
  yellow: '#8a5a06',
  blue: '#3d58d6',
  magenta: '#9a3fb8',
  cyan: '#0f7b8c',
  white: '#8a8c96',
  brightBlack: '#5b5d68',
  brightRed: '#d9534d',
  brightGreen: '#2a9d68',
  brightYellow: '#a8680a',
  brightBlue: '#5570e6',
  brightMagenta: '#b455d1',
  brightCyan: '#1593a6',
  brightWhite: '#3c3e47',
};

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Colors come from the app tokens so the terminal follows the light and dark themes. */
function currentTheme(): ITheme {
  const light = document.documentElement.dataset['theme'] === 'light';
  return {
    ...(light ? ANSI_LIGHT : ANSI_DARK),
    background: token('--color-fill-1'),
    foreground: token('--color-text'),
    cursor: token('--color-text'),
    cursorAccent: token('--color-fill-1'),
    selectionBackground: light ? '#3d58d640' : '#86a0ff40',
  };
}

new MutationObserver(() => {
  const theme = currentTheme();
  for (const { term } of entries.values()) term.options.theme = theme;
}).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

luna.terminal.onData(({ id, data }) => {
  const entry = entries.get(id);
  if (entry) entry.term.write(data);
  else pending.set(id, [...(pending.get(id) ?? []), data]);
});

/** Creates the xterm side of a terminal whose shell the main process already started. */
export function registerTerminal(id: string): void {
  const term = new Terminal({
    cursorBlink: true,
    scrollback: 5000,
    fontFamily: token('--font-mono'),
    fontSize: 12.5,
    theme: currentTheme(),
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.loadAddon(
    new WebLinksAddon((event, uri) => {
      if (event.ctrlKey || event.metaKey) window.open(uri);
    }),
  );
  term.onData((data) => void luna.terminal.write(id, data));
  term.onResize(({ cols, rows }) => void luna.terminal.resize(id, cols, rows));
  term.attachCustomKeyEventHandler((e) => {
    if (e.type !== 'keydown' || !e.ctrlKey) return true;
    // Let the app handle its own terminal shortcuts.
    if (e.code === 'Backquote') return false;
    if (e.code === 'KeyC' && (e.shiftKey || term.hasSelection())) {
      void navigator.clipboard.writeText(term.getSelection()).catch(() => undefined);
      term.clearSelection();
      return false;
    }
    // Returning false leaves the browser's paste event to xterm.
    if (e.code === 'KeyV') return false;
    return true;
  });
  const host = document.createElement('div');
  host.style.height = '100%';
  entries.set(id, { term, fit, host, opened: false });
  for (const chunk of pending.get(id) ?? []) term.write(chunk);
  pending.delete(id);
}

/** Shows a terminal in the container, fitted to it. Call again when the container resizes. */
export function attachTerminal(id: string, container: HTMLElement): void {
  const entry = entries.get(id);
  if (!entry) return;
  if (entry.host.parentElement !== container) container.replaceChildren(entry.host);
  if (!entry.opened) {
    entry.term.open(entry.host);
    entry.opened = true;
  }
  fitTerminal(id);
}

export function fitTerminal(id: string): void {
  const entry = entries.get(id);
  if (!entry?.opened || !entry.host.clientWidth || !entry.host.clientHeight) return;
  entry.fit.fit();
}

export function focusTerminal(id: string): void {
  entries.get(id)?.term.focus();
}

export function disposeTerminal(id: string): void {
  const entry = entries.get(id);
  if (!entry) return;
  entry.term.dispose();
  entry.host.remove();
  entries.delete(id);
}
