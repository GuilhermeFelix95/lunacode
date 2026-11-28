import { useEffect, useRef } from 'react';
import type { PluginPanel } from '@luna/shared';
import { luna } from '../../ipc/luna';
import styles from './PluginPanelFrame.module.css';

/**
 * A plugin's panel page. The frame is sandboxed without `allow-same-origin`, so the page cannot
 * reach `window.luna` or the app. It talks to its plugin only through `postMessage`, which this
 * component relays; a message is accepted only from this frame.
 */
export function PluginPanelFrame({ panel }: { panel: PluginPanel }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const { pluginId, id, url, title } = panel;

  useEffect(() => {
    const fromPanel = (event: MessageEvent): void => {
      if (event.source !== frame.current?.contentWindow) return;
      void luna.plugins.panelMessage(pluginId, id, event.data);
    };
    window.addEventListener('message', fromPanel);
    const stop = luna.plugins.onPanelPost((post) => {
      if (post.pluginId !== pluginId || post.panelId !== id) return;
      frame.current?.contentWindow?.postMessage(post.data, '*');
    });
    return () => {
      window.removeEventListener('message', fromPanel);
      stop();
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
