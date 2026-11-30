import type { ChatItem } from './session.reducer';
import { toolTarget } from './session-state';

const MESSAGE_MAX = 1500;
const RECENT_MESSAGES = 6;
const FILES_MAX = 30;
const BRIEF_MAX = 12_000;

const clip = (text: string, max: number): string => {
  const flat = text.trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

/** Files the agent changed, from the paths of its edit/write style tool calls. */
export function touchedFiles(items: readonly ChatItem[]): string[] {
  const files = new Set<string>();
  for (const item of items) {
    if (item.kind !== 'tool' || item.isError || !/edit|write|patch/i.test(item.name)) continue;
    const target = toolTarget(item.input);
    if (target) files.add(target);
  }
  return [...files].slice(-FILES_MAX);
}

/**
 * The brief a new agent receives to carry on another agent's work. Built from the transcript Luna
 * already holds, so it works even when the first agent can no longer answer (limits, errors).
 */
export function buildHandoffBrief(
  items: readonly ChatItem[],
  from: string,
  folder: string,
  note?: string,
): string {
  const talk = items.filter((i) => i.kind === 'user' || i.kind === 'assistant');
  const first = talk.find((i) => i.kind === 'user');
  const recent = talk.slice(-RECENT_MESSAGES);
  const files = touchedFiles(items);
  const lastError = [...items].reverse().find((i) => i.kind === 'error');
  const trimmedNote = note?.trim();

  const parts = [
    `You are taking over a task from ${from}, which worked in this same folder (${folder}). Continue it; do not start over.`,
    trimmedNote ? `## Additional instructions\n${clip(trimmedNote, MESSAGE_MAX)}` : '',
    first?.kind === 'user' ? `## Original request\n${clip(first.text, MESSAGE_MAX)}` : '',
    recent.length > 0
      ? `## Recent conversation\n${recent
          .map((i) => `${i.kind === 'user' ? 'User' : from}: ${clip(i.text, MESSAGE_MAX)}`)
          .join('\n\n')}`
      : '',
    files.length > 0 ? `## Files ${from} changed\n${files.map((f) => `- ${f}`).join('\n')}` : '',
    lastError?.kind === 'error' ? `## Last error\n${clip(lastError.message, 500)}` : '',
    '## How to continue',
    [
      '- First inspect the current state (git status and git diff); trust the files over this summary.',
      '- Keep the work already done; finish what is left of the request.',
      '- If something is unclear, ask the user before changing anything.',
    ].join('\n'),
  ];
  return clip(parts.filter(Boolean).join('\n\n'), BRIEF_MAX);
}

/** Full Markdown transcript saved to disk when the user selects full-context handoff. */
export function buildFullTranscript(
  items: readonly ChatItem[],
  from: string,
  folder: string,
): string {
  const lines: string[] = [`# Session Transcript (${from})`, `Workspace: ${folder}`, ''];
  for (const item of items) {
    if (item.kind === 'user') {
      lines.push(`## User\n${item.text.trim()}\n`);
    } else if (item.kind === 'assistant') {
      lines.push(`## ${from}\n${item.text.trim()}\n`);
    } else if (item.kind === 'tool') {
      const target = toolTarget(item.input);
      const header = target ? `### Tool: ${item.name} (${target})` : `### Tool: ${item.name}`;
      const output = item.output ? clip(item.output, 2000) : '';
      lines.push(`${header}${item.isError ? ' [ERROR]' : ''}`);
      if (output) lines.push('```\n' + output + '\n```');
      lines.push('');
    } else if (item.kind === 'error') {
      lines.push(`## Error\n${item.message}\n`);
    }
  }
  return lines.join('\n');
}

/** Brief pointing the receiving agent to the saved full transcript file. */
export function buildFullTranscriptHandoffPrompt(
  transcriptPath: string,
  items: readonly ChatItem[],
  from: string,
  folder: string,
  note?: string,
): string {
  const first = items.find((i) => i.kind === 'user');
  const files = touchedFiles(items);
  const trimmedNote = note?.trim();

  const parts = [
    `You are taking over a task from ${from} in ${folder}. Continue the work; do not start over.`,
    trimmedNote ? `## Additional instructions\n${clip(trimmedNote, MESSAGE_MAX)}` : '',
    `## Full transcript\nRead the complete prior session transcript at:\n\`${transcriptPath}\``,
    first?.kind === 'user' ? `## Original request\n${clip(first.text, MESSAGE_MAX)}` : '',
    files.length > 0 ? `## Files ${from} changed\n${files.map((f) => `- ${f}`).join('\n')}` : '',
    '## How to continue',
    [
      '- Read the full transcript file above and inspect `git status` / `git diff` first.',
      '- Keep the work already done; finish what is left of the request.',
    ].join('\n'),
  ];
  return clip(parts.filter(Boolean).join('\n\n'), BRIEF_MAX);
}
