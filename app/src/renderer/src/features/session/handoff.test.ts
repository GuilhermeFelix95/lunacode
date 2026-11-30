import { describe, expect, it } from 'vitest';
import {
  buildFullTranscript,
  buildFullTranscriptHandoffPrompt,
  buildHandoffBrief,
  touchedFiles,
} from './handoff';
import type { ChatItem } from './session.reducer';

const items: ChatItem[] = [
  { kind: 'user', id: '1', text: 'Add a login page' },
  { kind: 'assistant', id: '2', text: 'Created the form.' },
  { kind: 'tool', id: '3', name: 'Edit', input: { file_path: 'src/Login.tsx' } },
  { kind: 'tool', id: '4', name: 'Read', input: { file_path: 'src/other.ts' } },
  { kind: 'tool', id: '5', name: 'Write', input: { file_path: 'src/Login.tsx' } },
  { kind: 'tool', id: '6', name: 'Edit', input: { file_path: 'bad.ts' }, isError: true },
  { kind: 'error', id: '7', message: 'Usage limit reached' },
];

describe('handoff brief', () => {
  it('lists each changed file once and skips reads and failures', () => {
    expect(touchedFiles(items)).toEqual(['src/Login.tsx']);
  });

  it('carries the request, the recent talk, the files and the last error', () => {
    const brief = buildHandoffBrief(items, 'Claude Code', 'C:/proj');
    expect(brief).toContain('taking over a task from Claude Code');
    expect(brief).toContain('Add a login page');
    expect(brief).toContain('Claude Code: Created the form.');
    expect(brief).toContain('- src/Login.tsx');
    expect(brief).toContain('Usage limit reached');
  });

  it('stays within the size limit', () => {
    const big: ChatItem[] = Array.from({ length: 40 }, (_, i) => ({
      kind: 'user',
      id: String(i),
      text: 'x'.repeat(5000),
    }));
    expect(buildHandoffBrief(big, 'A', '/p').length).toBeLessThanOrEqual(12_000);
  });

  it('builds a full transcript and a prompt referencing the transcript path', () => {
    const transcript = buildFullTranscript(items, 'Claude Code', 'C:/proj');
    expect(transcript).toContain('# Session Transcript (Claude Code)');
    expect(transcript).toContain('### Tool: Edit (src/Login.tsx)');
    expect(transcript).toContain('## Error\nUsage limit reached');

    const prompt = buildFullTranscriptHandoffPrompt(
      '/tmp/handoff.md',
      items,
      'Claude Code',
      'C:/proj',
      'Focus on tests next',
    );
    expect(prompt).toContain('/tmp/handoff.md');
    expect(prompt).toContain('Focus on tests next');
    expect(prompt).toContain('- src/Login.tsx');
  });
});
