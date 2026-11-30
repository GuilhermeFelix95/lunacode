import { useEffect } from 'react';
import { luna } from '../../ipc/luna';

type Rgba = [number, number, number, number];

let probe: CanvasRenderingContext2D | null | undefined;

/** Any CSS color (rgb, hex, color-mix, color()...) as 0-255 RGBA, via a 1px canvas. */
function toRgba(css: string): Rgba {
  if (probe === undefined) {
    probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (probe) probe.canvas.width = probe.canvas.height = 1;
  }
  if (!probe) return [0, 0, 0, 0];
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, (d[3] ?? 0) / 255];
}

function toHex(r: number, g: number, b: number): string {
  const byte = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

const TRANSPARENT_OVERLAY = '#00000000';

/** Paints the window controls with the active theme: keeps the overlay background transparent. */
export function useTitleBarColors(): void {
  useEffect(() => {
    let frame = 0;
    let settle = 0;
    let last = '';
    const apply = () => {
      const [sr, sg, sb] = toRgba(getComputedStyle(document.body).color);
      const symbolColor = toHex(sr, sg, sb);
      if (symbolColor === last) return;
      last = symbolColor;
      void luna.app.setTitleBar({ color: TRANSPARENT_OVERLAY, symbolColor });
    };
    // Layout and theme changes animate, so sample now and again once they have settled.
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
      clearTimeout(settle);
      settle = window.setTimeout(apply, 450);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    // The right panel and the sidebar change the surface under the controls (and animate).
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-panel', 'data-sidebar'],
      subtree: true,
    });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    document.addEventListener('transitionend', sync, true);
    window.addEventListener('resize', sync);
    window.addEventListener('focus', sync);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      observer.disconnect();
      document.removeEventListener('transitionend', sync, true);
      window.removeEventListener('resize', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);
}
