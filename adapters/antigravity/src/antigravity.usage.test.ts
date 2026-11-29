import { describe, expect, it } from 'vitest';
import { parseUsage } from './antigravity.usage';

const reply = (groups: unknown[], extra: Record<string, unknown> = {}): string =>
  JSON.stringify({ status: 'SUCCESS', command: { name: 'usage', data: { groups } }, ...extra });

describe('parseUsage', () => {
  it('turns the remaining share of each bucket into used percent per group', () => {
    const usage = parseUsage(
      reply([
        {
          name: 'Gemini Models',
          buckets: [
            { window: 'weekly', remaining_fraction: 0.25, reset_time: '2026-12-03T11:15:46Z' },
            { window: '5h', remaining_fraction: 1, reset_time: '1970-01-01T00:00:00Z' },
          ],
        },
      ]),
    );

    expect(usage).toEqual({
      windows: [
        {
          id: 'weekly',
          group: 'Gemini Models',
          usedPercent: 75,
          resetsAt: Date.parse('2026-12-03T11:15:46Z'),
        },
        { id: 'five_hour', group: 'Gemini Models', usedPercent: 0, resetsAt: null },
      ],
    });
  });

  it('skips disabled and unknown buckets', () => {
    const usage = parseUsage(
      reply([
        {
          name: 'G',
          buckets: [
            { window: 'weekly', remaining_fraction: 0.5, disabled: true },
            { window: 'daily', remaining_fraction: 0.5 },
          ],
        },
      ]),
    );
    expect(usage).toBeNull();
  });

  it('returns null for anything that is not a successful usage reply', () => {
    expect(parseUsage('not json')).toBeNull();
    expect(parseUsage(JSON.stringify({ status: 'ERROR' }))).toBeNull();
    expect(parseUsage(JSON.stringify({ status: 'SUCCESS', response: 'hi' }))).toBeNull();
  });
});
