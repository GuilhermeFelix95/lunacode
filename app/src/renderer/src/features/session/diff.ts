export interface DiffLine {
  type: 'add' | 'del' | 'ctx';
  text: string;
}

export interface Hunk {
  lines: DiffLine[];
}

export interface FileChange {
  path: string;
  hunks: Hunk[];
  added: number;
  removed: number;
}

/** Above this many changed lines the diff is not rendered until the user asks. */
export const LARGE_DIFF_LINES = 2000;
/** LCS table cap: beyond this the whole snippet is shown as removed then added. */
const MAX_LCS_CELLS = 4_000_000;

const splitLines = (text: string): string[] => (text === '' ? [] : text.split('\n'));

/** Line diff of two snippets (LCS). Unchanged lines become context. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = splitLines(before);
  const b = splitLines(after);
  if (a.length * b.length > MAX_LCS_CELLS) {
    return [
      ...a.map((text): DiffLine => ({ type: 'del', text })),
      ...b.map((text): DiffLine => ({ type: 'add', text })),
    ];
  }
  const width = b.length + 1;
  const lcs = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i * width + j] =
        a[i] === b[j]
          ? lcs[(i + 1) * width + j + 1]! + 1
          : Math.max(lcs[(i + 1) * width + j]!, lcs[i * width + j + 1]!);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: 'ctx', text: a[i]! });
      i++;
      j++;
    } else if (lcs[(i + 1) * width + j]! >= lcs[i * width + j + 1]!) {
      out.push({ type: 'del', text: a[i++]! });
    } else {
      out.push({ type: 'add', text: b[j++]! });
    }
  }
  while (i < a.length) out.push({ type: 'del', text: a[i++]! });
  while (j < b.length) out.push({ type: 'add', text: b[j++]! });
  return out;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function toChange(path: string, hunks: Hunk[]): FileChange {
  let added = 0;
  let removed = 0;
  for (const h of hunks)
    for (const l of h.lines) {
      if (l.type === 'add') added++;
      if (l.type === 'del') removed++;
    }
  return { path, hunks, added, removed };
}

/**
 * Builds the file changes a tool request proposes, from the tool input alone
 * (Luna never reads the file). Returns null when the tool is not a file edit.
 * Without the file there are no real line numbers, so hunks carry none.
 */
export function fileChangesFromRequest(
  toolName: string,
  input: Record<string, unknown>,
): FileChange[] | null {
  const path = str(input.file_path) || str(input.path);
  if (!path) return null;
  switch (toolName) {
    case 'Edit':
      return [toChange(path, [{ lines: diffLines(str(input.old_string), str(input.new_string)) }])];
    case 'MultiEdit': {
      const edits = Array.isArray(input.edits) ? (input.edits as Record<string, unknown>[]) : [];
      return [
        toChange(
          path,
          edits.map((e) => ({ lines: diffLines(str(e.old_string), str(e.new_string)) })),
        ),
      ];
    }
    case 'Write':
      return [toChange(path, [{ lines: diffLines('', str(input.content)) }])];
    default:
      return null;
  }
}

/** Splits a path into its folder part (with trailing separator) and file name. */
export function splitPath(path: string): [string, string] {
  const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return [path.slice(0, i + 1), path.slice(i + 1)];
}
