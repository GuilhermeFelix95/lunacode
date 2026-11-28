const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60],
];

/** "3 days ago" in the given language, from a unix time in seconds. */
export function relativeTime(unixSeconds: number, locale: string, nowMs = Date.now()): string {
  const diff = Math.round(nowMs / 1000 - unixSeconds);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  for (const [unit, size] of STEPS) {
    if (diff >= size) return rtf.format(-Math.floor(diff / size), unit);
  }
  return rtf.format(0, 'second');
}
