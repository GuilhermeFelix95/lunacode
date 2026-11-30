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
  });

  it('adapts the GTA VI preset to light, dark, and system modes', () => {
    expect(resolveTheme('light', true, 'gta-vi')).toBe('gta-vi-light');
    expect(resolveTheme('dark', false, 'gta-vi')).toBe('gta-vi-dark');
    expect(resolveTheme('system', false, 'gta-vi')).toBe('gta-vi-light');
    expect(resolveTheme('system', true, 'gta-vi')).toBe('gta-vi-dark');
  });
});
