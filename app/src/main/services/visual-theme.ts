export type VisualTheme = 'light' | 'dark';

const SCHEME = /prefers-color-scheme\s*:\s*(dark|light)/gi;
// Always true / always false media conditions, so a page follows the theme chosen in the panel.
const ON = 'min-width: 0px';
const OFF = 'max-width: 0px';

/**
 * Makes a page show in the given theme: its `prefers-color-scheme` media queries answer for that
 * theme instead of the system one, and `data-theme`, a `dark` class and `color-scheme` are set on
 * the root element for pages that switch themes that way.
 */
export function applyVisualTheme(html: string, theme: VisualTheme): string {
  const rewritten = html.replace(SCHEME, (_, wanted: string) =>
    wanted.toLowerCase() === theme ? ON : OFF,
  );
  const shim =
    `<style>:root{color-scheme:${theme}}</style><script>(function(){` +
    `var d=document.documentElement;d.dataset.theme="${theme}";d.classList.toggle("dark",${theme === 'dark'});` +
    `var m=window.matchMedia.bind(window);window.matchMedia=function(q){` +
    `return m(String(q).replace(/prefers-color-scheme\\s*:\\s*(dark|light)/gi,function(_,w){` +
    `return w.toLowerCase()==="${theme}"?"${ON}":"${OFF}"}))}})()</script>`;
  return shim + rewritten;
}
