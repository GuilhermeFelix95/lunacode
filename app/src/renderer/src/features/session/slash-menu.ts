import type { CommandInfo } from '@luna/shared';

/** The leading command token up to the cursor, optionally preceded by whitespace. */
export function slashQuery(text: string, caret = text.length): string | null {
  const match = /^\s*[/$]([^\s/$]*)$/.exec(text.slice(0, caret));
  return match ? (match[1] ?? '') : null;
}

/** Replace only the leading command token and retain any remaining draft text. */
export function insertSlashCommand(text: string, caret: number, insert: string): string {
  if (slashQuery(text, caret) === null) return text;
  const prefix = /^\s*/.exec(text)?.[0] ?? '';
  const tokenEnd = text.slice(caret).search(/\s/);
  const suffix = tokenEnd < 0 ? '' : text.slice(caret + tokenEnd).trimStart();
  return prefix + insert + suffix;
}

/** Luna's own commands first, then commands whose name starts with the query, then those that merely contain it. */
export function filterCommands(commands: CommandInfo[], query: string): CommandInfo[] {
  const q = query.toLowerCase();
  const starts = commands.filter((c) => c.name.toLowerCase().startsWith(q));
  const contains = commands.filter(
    (c) => !c.name.toLowerCase().startsWith(q) && c.name.toLowerCase().includes(q),
  );
  const ranked = [...starts, ...contains];
  return [
    ...ranked.filter((c) => c.origin === 'luna'),
    ...ranked.filter((c) => c.origin !== 'luna'),
  ];
}
