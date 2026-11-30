import type { AsyncQuestion, ImageAttachment, PermissionRequest, SessionEvent } from '@luna/shared';

export type ChatItem =
  | { kind: 'user'; id: string; text: string; images?: ImageAttachment[] }
  | { kind: 'assistant'; id: string; text: string }
  | { kind: 'async-question'; id: string; text: string; questions: AsyncQuestion[] }
  | {
      kind: 'tool';
      id: string;
      name: string;
      input: Record<string, unknown>;
      output?: string;
      isError?: boolean;
    }
  | { kind: 'error'; id: string; message: string }
  | {
      kind: 'decision';
      id: string;
      request: PermissionRequest;
      outcome: DecisionOutcome;
      /** Result of the linked tool call, once the CLI reports it. */
      result?: { output: string; isError: boolean };
    };

/** How a permission request ended. `allowed` means Luna sent the allow; the CLI does the write. */
export type DecisionOutcome = 'allowed' | 'denied' | 'canceled';

export interface SessionState {
  items: ChatItem[];
  /** Text streamed so far for the assistant message in progress. */
  streaming: string;
  permissions: PermissionRequest[];
  permissionMode: string | null;
  busy: boolean;
  /** Effort the CLI reported for the last finished turn. */
  appliedEffort: string | null;
  /** Context window use as reported by the CLI; null until it reports. */
  context: { used: number; max: number } | null;
}

export const initialSessionState = (permissionMode: string | null): SessionState => ({
  items: [],
  streaming: '',
  permissions: [],
  permissionMode,
  busy: false,
  appliedEffort: null,
  context: null,
});

let counter = 0;
const nextId = (): string => `local-${++counter}`;

export function addUserMessage(
  state: SessionState,
  text: string,
  images?: ImageAttachment[],
): SessionState {
  return {
    ...state,
    busy: true,
    items: [
      ...state.items.filter((item) => item.kind !== 'async-question'),
      { kind: 'user', id: nextId(), text, ...(images?.length && { images }) },
    ],
  };
}

export function applySessionEvent(state: SessionState, event: SessionEvent): SessionState {
  switch (event.type) {
    case 'history':
      return {
        ...state,
        items: event.messages
          .filter(
            (message, index) =>
              !(
                message.role === 'assistant' &&
                message.questions?.length &&
                event.messages.slice(index + 1).some((later) => later.role === 'user')
              ),
          )
          .map((message) =>
            message.role === 'tool'
              ? {
                  kind: 'tool',
                  id: message.id,
                  name: message.name,
                  input: message.input,
                  ...(message.output !== undefined && { output: message.output }),
                  ...(message.isError !== undefined && { isError: message.isError }),
                }
              : message.role === 'assistant' && message.questions?.length
                ? {
                    kind: 'async-question',
                    id: message.id,
                    text: message.text,
                    questions: message.questions,
                  }
                : {
                    kind: message.role,
                    id: message.id,
                    text: message.text,
                    ...(message.role === 'user' &&
                      message.images?.length && { images: message.images }),
                  },
          ),
      };
    case 'session_started':
      return { ...state, permissionMode: event.permissionMode };
    case 'text_delta':
      return { ...state, streaming: state.streaming + event.text };
    case 'message':
      return {
        ...state,
        streaming: event.questions?.length ? state.streaming : '',
        items: [
          ...state.items,
          event.questions?.length
            ? { kind: 'async-question', id: event.id, text: event.text, questions: event.questions }
            : { kind: 'assistant', id: event.id, text: event.text },
        ],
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
        items: state.items.map((item) => {
          if (item.kind === 'tool' && item.id === event.toolCallId) {
            return { ...item, output: event.output, isError: event.isError };
          }
          if (item.kind === 'decision' && item.request.toolCallId === event.toolCallId) {
            return { ...item, result: { output: event.output, isError: event.isError } };
          }
          return item;
        }),
      };
    case 'permission_request':
      return { ...state, permissions: [...state.permissions, event.request] };
    case 'effort_applied':
      return { ...state, appliedEffort: event.level };
    case 'context_usage':
      return { ...state, context: { used: event.usedTokens, max: event.maxTokens } };
    case 'turn_completed':
      return {
        ...state,
        busy: false,
        streaming: '',
        permissions: [],
        items: withDecisions(
          state.streaming
            ? [...state.items, { kind: 'assistant', id: nextId(), text: state.streaming }]
            : state.items,
          state.permissions.map((r) => decisionItem(r, 'canceled')),
        ),
      };
    case 'error':
      return {
        ...state,
        busy: false,
        streaming: '',
        items: [
          ...state.items,
          ...(state.streaming
            ? [{ kind: 'assistant' as const, id: nextId(), text: state.streaming }]
            : []),
          { kind: 'error', id: nextId(), message: event.message },
        ],
      };
  }
}

const decisionItem = (request: PermissionRequest, outcome: DecisionOutcome): ChatItem => ({
  kind: 'decision',
  id: `decision-${request.id}`,
  request,
  outcome,
});

/**
 * Adds decisions to the chat. A decision replaces the tool row it is about, so one action shows
 * as one row; the tool's result, if already known, moves onto the decision.
 */
function withDecisions(items: ChatItem[], decisions: ChatItem[]): ChatItem[] {
  let next = items;
  const added: ChatItem[] = [];
  for (const d of decisions) {
    if (d.kind !== 'decision') continue;
    const id = d.request.toolCallId;
    const tool = id ? next.find((i) => i.kind === 'tool' && i.id === id) : undefined;
    if (tool?.kind === 'tool') {
      next = next.filter((i) => i !== tool);
      added.push(
        tool.output !== undefined
          ? { ...d, result: { output: tool.output, isError: tool.isError ?? false } }
          : d,
      );
    } else {
      added.push(d);
    }
  }
  return [...next, ...added];
}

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
    items: withDecisions(state.items, [decisionItem(request, outcome)]),
  };
}
