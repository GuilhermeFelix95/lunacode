import { describe, expect, it } from 'vitest';
import { relativeTime } from './relative-time';

const NOW = 1_700_000_000_000;

describe('relativeTime', () => {
  it('formats days in English and Portuguese', () => {
    const threeDaysAgo = NOW / 1000 - 3 * 86_400;
    expect(relativeTime(threeDaysAgo, 'en', NOW)).toBe('3 days ago');
    expect(relativeTime(threeDaysAgo, 'pt-BR', NOW)).toBe('há 3 dias');
  });

  it('says now for a very recent commit', () => {
    expect(relativeTime(NOW / 1000 - 5, 'en', NOW)).toBe('now');
  });
});
