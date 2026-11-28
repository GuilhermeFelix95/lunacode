import type { PermissionRequest } from './permissions';

export type SessionEvent =
  | { type: 'session_started'; sessionId: string; permissionMode: string; cliVersion?: string }
  | { type: 'text_delta'; text: string }
  | { type: 'message'; id: string; text: string }
  | { type: 'tool_call'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; toolCallId: string; output: string; isError: boolean }
  | { type: 'permission_request'; request: PermissionRequest }
  | { type: 'turn_completed'; isError: boolean; costUsd?: number; durationMs?: number }
  | { type: 'error'; message: string };

export type SessionEventType = SessionEvent['type'];
