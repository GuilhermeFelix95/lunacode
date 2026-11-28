import { useEffect } from 'react';
import { luna } from '../../ipc/luna';

/** The first opaque background found walking up from the element at the top right. */
function topBarColor(): string {
  let el: Element | null = document.elementFromPoint(window.innerWidth - 8, 8);
  while (el) {
    const bg = getComputedStyle(el).backgroundColor;
    if (!/^rgba\(.*,\s*0\)$/.test(bg) && bg !== 'transparent') return bg;
    el = el.parentElement;
  }
  return getComputedStyle(document.body).backgroundColor;
}

/** Paints the window controls with the active theme: matches the surface under them. */
export function useTitleBarColors(): void {
  useEffect(() => {
    let frame = 0;
    let last = '';
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const colors = { color: topBarColor(), symbolColor: getComputedStyle(document.body).color };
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
    // The right panel, when open, is the surface under the controls.
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-panel'],
      subtree: true,
    });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
}
