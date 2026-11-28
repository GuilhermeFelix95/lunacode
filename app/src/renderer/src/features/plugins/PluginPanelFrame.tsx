import { useEffect, useRef } from 'react';
import type { PluginPanel } from '@luna/shared';
import { luna } from '../../ipc/luna';
import styles from './PluginPanelFrame.module.css';

/** Tokens a panel page receives so it can match the app. Values only; no code or URLs. */
const THEME_TOKENS = [
  '--color-bg',
  '--color-surface',
  '--color-fill-1',
  '--color-fill-2',
  '--color-text',
  '--color-text-muted',
  '--color-border',
  '--color-divider',
  '--color-primary',
  '--color-on-primary',
  '--color-accent',
  '--color-danger',
  '--color-success',
  '--color-warn',
  '--radius-sm',
  '--radius-md',
  '--font-sans',
  '--font-mono',
] as const;

/** Current values of the theme tokens, including a plugin theme that is applied. */
function readTheme(): { type: 'luna.theme'; scheme: string; tokens: Record<string, string> } {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const tokens: Record<string, string> = {};
  for (const name of THEME_TOKENS) tokens[name] = style.getPropertyValue(name).trim();
  return { type: 'luna.theme', scheme: root.dataset['theme'] ?? 'light', tokens };
}

/**
 * A plugin's panel page. The frame is sandboxed without `allow-same-origin`, so the page cannot
 * reach `window.luna` or the app. It talks to its plugin only through `postMessage`, which this
 * component relays; a message is accepted only from this frame. The page also gets a
 * `luna.theme` message on load and whenever the theme changes.
 */
export function PluginPanelFrame({ panel }: { panel: PluginPanel }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const { pluginId, id, url, title } = panel;

  useEffect(() => {
    const sendTheme = (): void => frame.current?.contentWindow?.postMessage(readTheme(), '*');
    const fromPanel = (event: MessageEvent): void => {
      if (event.source !== frame.current?.contentWindow) return;
      void luna.plugins.panelMessage(pluginId, id, event.data);
    };
    window.addEventListener('message', fromPanel);
    const stop = luna.plugins.onPanelPost((post) => {
      if (post.pluginId !== pluginId || post.panelId !== id) return;
      frame.current?.contentWindow?.postMessage(post.data, '*');
    });
    const frameEl = frame.current;
    frameEl?.addEventListener('load', sendTheme);
    const observer = new MutationObserver(sendTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      window.removeEventListener('message', fromPanel);
      stop();
      frameEl?.removeEventListener('load', sendTheme);
      observer.disconnect();
    };
  }, [pluginId, id]);

  return (
    <iframe
      ref={frame}
      className={styles.frame}
      src={url}
      title={title}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
    />
  );
}
