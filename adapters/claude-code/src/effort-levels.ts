import type { EffortInfo } from '@luna/shared';

/** Effort levels of Claude Code (`EffortLevel` in the Agent SDK). */
export const CLAUDE_EFFORT_LEVELS = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'xhigh', label: 'Extra high' },
  { id: 'max', label: 'Max' },
] as const satisfies readonly EffortInfo[];

export type ClaudeEffortId = (typeof CLAUDE_EFFORT_LEVELS)[number]['id'];

export function isClaudeEffort(id: string): id is ClaudeEffortId {
  return CLAUDE_EFFORT_LEVELS.some((level) => level.id === id);
}
