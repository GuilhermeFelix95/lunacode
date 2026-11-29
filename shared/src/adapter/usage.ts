/** One usage window of a CLI plan, as reported by the CLI itself. */
export interface UsageWindow {
  /** `five_hour`: the short rolling window; `weekly`: the long one. */
  id: 'five_hour' | 'weekly';
  /** Set when the plan has several quota groups (e.g. one per model family). */
  group?: string;
  /** 0-100. */
  usedPercent: number;
  /** When the window resets, in epoch milliseconds; null when unknown. */
  resetsAt: number | null;
}

export interface UsageInfo {
  windows: UsageWindow[];
}
