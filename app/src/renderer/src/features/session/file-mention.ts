export interface MentionMatch {
  query: string;
  start: number;
  end: number;
}

/** Finds an active `@path` mention immediately before `caret`, or null if none. */
export function mentionQuery(text: string, caret: number): MentionMatch | null {
  const before = text.slice(0, caret);
  const match = /(?:^|\s)@([^\s@]*)$/.exec(before);
  if (!match) return null;
  const query = match[1] ?? '';
  const start = caret - query.length - 1;
  return { query, start, end: caret };
}

/** Replaces the active `@query` with `@relativePath ` and returns the updated draft. */
export function insertFileMention(text: string, caret: number, relativePath: string): string {
  const active = mentionQuery(text, caret);
  if (!active) return text;
  const after = text.slice(active.end);
  const pad = after.startsWith(' ') || relativePath.endsWith('/') ? '' : ' ';
  return `${text.slice(0, active.start)}@${relativePath}${pad}${after}`;
}
