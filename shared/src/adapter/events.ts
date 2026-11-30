import type { PermissionRequest } from './permissions';
import type { ImageAttachment } from './session';

export interface AsyncQuestion {
  title: string;
  options: string[];
}

export type SessionHistoryEntry =
  | {
      id: string;
      role: 'user' | 'assistant';
      text: string;
      images?: ImageAttachment[];
      questions?: AsyncQuestion[];
    }
  | {
      id: string;
      role: 'tool';
      name: string;
      input: Record<string, unknown>;
      output?: string;
      isError?: boolean;
    };

export type SessionEvent =
  | { type: 'session_started'; sessionId: string; permissionMode: string; cliVersion?: string }
  | { type: 'history'; messages: SessionHistoryEntry[] }
  | { type: 'text_delta'; text: string }
  | { type: 'message'; id: string; text: string; questions?: AsyncQuestion[] }
  | { type: 'tool_call'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; toolCallId: string; output: string; isError: boolean }
  | { type: 'permission_request'; request: PermissionRequest }
  | { type: 'turn_completed'; isError: boolean; costUsd?: number; durationMs?: number }
  /** Effort level the CLI reports it actually used for the turn that just ended. */
  | { type: 'effort_applied'; level: string }
  /** Context window use as reported by the CLI; never estimated by Luna. */
  | { type: 'context_usage'; usedTokens: number; maxTokens: number }
  | { type: 'error'; message: string };

export type SessionEventType = SessionEvent['type'];
