import { describe, expect, it } from 'vitest';
import { resolveTheme } from './resolve-theme';

describe('resolveTheme', () => {
  it('follows the system setting in system mode', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('ignores the system setting in explicit modes', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('gta-vi-light', false)).toBe('gta-vi-light');
    expect(resolveTheme('gta-vi-light', true)).toBe('gta-vi-light');
    expect(resolveTheme('gta-vi-dark', false)).toBe('gta-vi-dark');
    expect(resolveTheme('gta-vi-dark', true)).toBe('gta-vi-dark');
    expect(resolveTheme('gta-vi', false)).toBe('gta-vi-dark');
  });
});
