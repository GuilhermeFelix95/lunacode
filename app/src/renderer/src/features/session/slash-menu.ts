import type { CommandInfo } from '@luna/shared';

/** The text after the leading `/` (or `$`) while the whole draft is still that one token; otherwise null. */
export function slashQuery(text: string): string | null {
  const match = /^[/$]([^\s/$]*)$/.exec(text);
  return match ? (match[1] ?? '') : null;
}

/** Commands whose name starts with the query, then those that merely contain it. */
export function filterCommands(commands: CommandInfo[], query: string): CommandInfo[] {
  const q = query.toLowerCase();
  const starts = commands.filter((c) => c.name.toLowerCase().startsWith(q));
  const contains = commands.filter(
    (c) => !c.name.toLowerCase().startsWith(q) && c.name.toLowerCase().includes(q),
  );
  return [...starts, ...contains];
}
