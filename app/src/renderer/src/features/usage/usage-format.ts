/** Time left until a reset as short text (`2d 3h`, `3h 20m`, `45m`); null when unknown. */
export function timeUntil(resetsAt: number | null, now: number): string | null {
  if (resetsAt === null) return null;
  const minutes = Math.max(0, Math.floor((resetsAt - now) / 60_000));
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function usageLevel(percent: number): 'ok' | 'warn' | 'danger' {
  return percent >= 95 ? 'danger' : percent >= 80 ? 'warn' : 'ok';
}
