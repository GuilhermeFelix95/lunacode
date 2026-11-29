import { describe, expect, it } from 'vitest';
import { applyVisualTheme } from './visual-theme';

describe('applyVisualTheme', () => {
  const html =
    '<style>@media (prefers-color-scheme: dark){a{color:#fff}}@media (prefers-color-scheme:light){a{color:#000}}</style>';

  it('makes the dark query always true and the light one always false for dark', () => {
    const out = applyVisualTheme(html, 'dark');
    expect(out).toContain('@media (min-width: 0px){a{color:#fff}}');
    expect(out).toContain('@media (max-width: 0px){a{color:#000}}');
    expect(out).toContain('color-scheme:dark');
  });

  it('does the opposite for light', () => {
    const out = applyVisualTheme(html, 'light');
    expect(out).toContain('@media (max-width: 0px){a{color:#fff}}');
    expect(out).toContain('@media (min-width: 0px){a{color:#000}}');
    expect(out).toContain('classList.toggle("dark",false)');
  });
});

describe('the injected matchMedia shim', () => {
  it('keeps its regular expression intact', () => {
    expect(applyVisualTheme('', 'dark')).toContain(
      String.raw`prefers-color-scheme\s*:\s*(dark|light)`,
    );
  });
});
