import type { SessionStatus } from '../../components/StateDot/StateDot';
import type { ChatItem, SessionState } from './session.reducer';

/** Visible state of a session: needs-you wins over everything, then working, failed, idle. */
export function deriveSessionStatus(
  state: Pick<SessionState, 'permissions' | 'busy' | 'items'>,
): SessionStatus {
  if (state.permissions.length > 0) return 'needs-you';
  if (state.busy) return 'working';
  if (state.items[state.items.length - 1]?.kind === 'error') return 'failed';
  return 'idle';
}

/** Last folder name of a path, for grouping sessions by project. */
export function projectName(cwd: string): string {
  const parts = cwd.split(/[\\/]+/).filter(Boolean);
  return parts[parts.length - 1] ?? cwd;
}

const TITLE_MAX = 40;

/** First user message, shortened; empty when the session has none yet. */
export function sessionTitle(items: readonly ChatItem[]): string {
  const first = items.find((i) => i.kind === 'user');
  if (first?.kind !== 'user') return '';
  const text = first.text.replace(/\s+/g, ' ').trim();
  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX - 1)}…` : text;
}

/** The most telling string of a tool input (path, command, pattern or url). */
export function toolTarget(input: Record<string, unknown>): string {
  for (const key of ['file_path', 'path', 'command', 'pattern', 'url', 'query']) {
    const value = input[key];
    if (typeof value === 'string' && value) return value;
  }
  return '';
}
