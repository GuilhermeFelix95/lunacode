import { describe, expect, it } from 'vitest';
import { applyVisualMobile, applyVisualTheme } from './visual-theme';

describe('applyVisualMobile', () => {
  it('adds a device-width viewport and flips the touch media queries', () => {
    const out = applyVisualMobile(
      '@media (hover: hover){a{x:1}}@media (pointer:coarse){a{x:2}}@media (hover:none){a{x:3}}',
    );
    expect(out).toContain('width=device-width');
    expect(out).toContain('@media (max-width: 0px){a{x:1}}');
    expect(out).toContain('@media (min-width: 0px){a{x:2}}');
    expect(out).toContain('@media (min-width: 0px){a{x:3}}');
  });
});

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
