import { describe, expect, it } from 'vitest';
import { timeUntil, usageLevel } from './usage-format';

const now = Date.parse('2026-01-01T00:00:00Z');

describe('timeUntil', () => {
  it('shows days and hours, hours and minutes, or minutes', () => {
    expect(timeUntil(now + (2 * 1440 + 3 * 60 + 5) * 60_000, now)).toBe('2d 3h');
    expect(timeUntil(now + (3 * 60 + 20) * 60_000, now)).toBe('3h 20m');
    expect(timeUntil(now + 45 * 60_000, now)).toBe('45m');
  });

  it('is null when unknown and 0m once past', () => {
    expect(timeUntil(null, now)).toBeNull();
    expect(timeUntil(now - 1000, now)).toBe('0m');
  });
});

describe('usageLevel', () => {
  it('warns at 80 and flags danger at 95', () => {
    expect([usageLevel(10), usageLevel(80), usageLevel(95)]).toEqual(['ok', 'warn', 'danger']);
  });
});
