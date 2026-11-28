import { useEffect } from 'react';
import { luna } from '../../ipc/luna';

/** Paints the window controls with the active theme: the top bar is the page background. */
export function useTitleBarColors(): void {
  useEffect(() => {
    let frame = 0;
    let last = '';
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const style = getComputedStyle(document.body);
        const colors = { color: style.backgroundColor, symbolColor: style.color };
        const key = colors.color + colors.symbolColor;
        if (key === last) return;
        last = key;
        void luna.app.setTitleBar(colors);
      });
    };
    sync();
    // Theme mode sets data-theme; plugin themes add style elements to <head>.
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
}
