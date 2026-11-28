import type { PermissionModeInfo } from '@luna/shared';

/** Modes of the Claude Code CLI, verbatim ids. */
export const CLAUDE_PERMISSION_MODES = [
  {
    id: 'default',
    label: 'Default',
    description: 'Asks before risky actions.',
    skipsApproval: false,
  },
  {
    id: 'acceptEdits',
    label: 'Accept edits',
    description: 'Auto-accepts file edits.',
    skipsApproval: true,
  },
  { id: 'plan', label: 'Plan', description: 'Plans without running tools.', skipsApproval: false },
  {
    id: 'auto',
    label: 'Auto',
    description: 'A classifier approves or denies prompts.',
    skipsApproval: true,
  },
  {
    id: 'dontAsk',
    label: "Don't ask",
    description: 'Denies anything not pre-approved.',
    skipsApproval: false,
  },
  {
    id: 'bypassPermissions',
    label: 'Bypass permissions',
    description: 'Skips every permission check.',
    skipsApproval: true,
  },
] as const satisfies readonly PermissionModeInfo[];

export type ClaudePermissionModeId = (typeof CLAUDE_PERMISSION_MODES)[number]['id'];

export function isClaudePermissionMode(id: string): id is ClaudePermissionModeId {
  return CLAUDE_PERMISSION_MODES.some((m) => m.id === id);
}
