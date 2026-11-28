import type { PermissionRequest, SessionEvent } from '@luna/shared';

export type ChatItem =
  | { kind: 'user'; id: string; text: string }
  | { kind: 'assistant'; id: string; text: string }
  | {
      kind: 'tool';
      id: string;
      name: string;
      input: Record<string, unknown>;
      output?: string;
      isError?: boolean;
    }
  | { kind: 'error'; id: string; message: string }
  | { kind: 'decision'; id: string; request: PermissionRequest; outcome: DecisionOutcome };

/** How a permission request ended. `allowed` means Luna sent the allow; the CLI does the write. */
export type DecisionOutcome = 'allowed' | 'denied' | 'canceled';

export interface SessionState {
  items: ChatItem[];
  /** Text streamed so far for the assistant message in progress. */
  streaming: string;
  permissions: PermissionRequest[];
  permissionMode: string | null;
  busy: boolean;
}

export const initialSessionState = (permissionMode: string | null): SessionState => ({
  items: [],
  streaming: '',
  permissions: [],
  permissionMode,
  busy: false,
});

let counter = 0;
const nextId = (): string => `local-${++counter}`;

export function addUserMessage(state: SessionState, text: string): SessionState {
  return {
    ...state,
    busy: true,
    items: [...state.items, { kind: 'user', id: nextId(), text }],
  };
}

export function applySessionEvent(state: SessionState, event: SessionEvent): SessionState {
  switch (event.type) {
    case 'session_started':
      return { ...state, permissionMode: event.permissionMode };
    case 'text_delta':
      return { ...state, streaming: state.streaming + event.text };
    case 'message':
      return {
        ...state,
        streaming: '',
        items: [...state.items, { kind: 'assistant', id: event.id, text: event.text }],
      };
    case 'tool_call':
      return {
        ...state,
        items: [
          ...state.items,
          { kind: 'tool', id: event.id, name: event.name, input: event.input },
        ],
      };
    case 'tool_result':
      return {
        ...state,
        items: state.items.map((item) =>
          item.kind === 'tool' && item.id === event.toolCallId
            ? { ...item, output: event.output, isError: event.isError }
            : item,
        ),
      };
    case 'permission_request':
      return { ...state, permissions: [...state.permissions, event.request] };
    case 'turn_completed':
      return {
        ...state,
        busy: false,
        streaming: '',
        permissions: [],
        items: [...state.items, ...state.permissions.map((r) => decisionItem(r, 'canceled'))],
      };
    case 'error':
      return {
        ...state,
        busy: false,
        items: [...state.items, { kind: 'error', id: nextId(), message: event.message }],
      };
  }
}

const decisionItem = (request: PermissionRequest, outcome: DecisionOutcome): ChatItem => ({
  kind: 'decision',
  id: `decision-${request.id}`,
  request,
  outcome,
});

/** Moves a pending request into the chat as a folded decision. No-op if it is no longer pending. */
export function resolvePermission(
  state: SessionState,
  requestId: string,
  outcome: DecisionOutcome,
): SessionState {
  const request = state.permissions.find((p) => p.id === requestId);
  if (!request) return state;
  return {
    ...state,
    permissions: state.permissions.filter((p) => p.id !== requestId),
    items: [...state.items, decisionItem(request, outcome)],
  };
}
