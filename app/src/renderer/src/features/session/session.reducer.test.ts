import { describe, expect, it } from 'vitest';
import {
  addUserMessage,
  applySessionEvent,
  initialSessionState,
  resolvePermission,
} from './session.reducer';

describe('session reducer', () => {
  it('retains asynchronous questions after the agent turn ends', () => {
    let s = addUserMessage(initialSessionState(null), 'ask');
    s = applySessionEvent(s, {
      type: 'message',
      id: 'q1',
      text: 'Choose',
      questions: [{ title: 'Which?', options: ['A', 'B'] }],
    });
    s = applySessionEvent(s, { type: 'turn_completed', isError: false });
    expect(s.items.at(-1)).toMatchObject({
      kind: 'async-question',
      id: 'q1',
      questions: [{ title: 'Which?' }],
    });
    s = addUserMessage(s, 'A');
    expect(s.items.some((item) => item.kind === 'async-question')).toBe(false);
  });

  it('does not reopen a question already followed by a user reply in restored history', () => {
    const state = applySessionEvent(initialSessionState(null), {
      type: 'history',
      messages: [
        {
          id: 'q1',
          role: 'assistant',
          text: 'Choose',
          questions: [{ title: 'Which?', options: ['A', 'B'] }],
        },
        { id: 'u1', role: 'user', text: 'A' },
      ],
    });
    expect(state.items.some((item) => item.kind === 'async-question')).toBe(false);
  });
  it('restores messages and tool results in their native order', () => {
    const state = applySessionEvent(initialSessionState(null), {
      type: 'history',
      messages: [
        { id: 'u', role: 'user', text: 'Run it' },
        {
          id: 't',
          role: 'tool',
          name: 'commandExecution',
          input: { command: 'echo ok' },
          output: 'ok',
          isError: false,
        },
        { id: 'a', role: 'assistant', text: 'Done' },
      ],
    });
    expect(state.items.map((item) => item.kind)).toEqual(['user', 'tool', 'assistant']);
    expect(state.items[1]).toMatchObject({ id: 't', output: 'ok', isError: false });
  });
  it('replaces streamed text with the final assistant message', () => {
    let s = addUserMessage(initialSessionState('default'), 'hi');
    s = applySessionEvent(s, { type: 'text_delta', text: 'Hel' });
    s = applySessionEvent(s, { type: 'text_delta', text: 'lo' });
    expect(s.streaming).toBe('Hello');
    s = applySessionEvent(s, { type: 'message', id: 'm1', text: 'Hello' });
    expect(s.streaming).toBe('');
    expect(s.items.map((i) => i.kind)).toEqual(['user', 'assistant']);
  });

  it('keeps partial assistant text when a turn ends before the final message', () => {
    let s = addUserMessage(initialSessionState(null), 'run');
    s = applySessionEvent(s, { type: 'text_delta', text: 'Partial response' });
    s = applySessionEvent(s, { type: 'turn_completed', isError: true });
    expect(s.streaming).toBe('');
    expect(s.items.at(-1)).toMatchObject({ kind: 'assistant', text: 'Partial response' });
  });

  it('keeps partial text before an error without duplicating it at turn completion', () => {
    let s = addUserMessage(initialSessionState(null), 'run');
    s = applySessionEvent(s, { type: 'text_delta', text: 'Partial response' });
    s = applySessionEvent(s, { type: 'error', message: 'Connection failed' });
    s = applySessionEvent(s, { type: 'turn_completed', isError: true });
    expect(s.items.slice(-2)).toMatchObject([
      { kind: 'assistant', text: 'Partial response' },
      { kind: 'error', message: 'Connection failed' },
    ]);
  });

  it('attaches tool results to their call', () => {
    let s = initialSessionState(null);
    s = applySessionEvent(s, { type: 'tool_call', id: 't1', name: 'Read', input: {} });
    s = applySessionEvent(s, {
      type: 'tool_result',
      toolCallId: 't1',
      output: 'ok',
      isError: false,
    });
    expect(s.items[0]).toMatchObject({ kind: 'tool', output: 'ok', isError: false });
  });

  it('tracks permission requests and busy state', () => {
    const request = { id: 'p1', toolName: 'Bash', input: {}, canAlwaysAllow: true };
    let s = addUserMessage(initialSessionState(null), 'run');
    expect(s.busy).toBe(true);
    s = applySessionEvent(s, { type: 'permission_request', request });
    expect(s.permissions).toEqual([request]);
    const denied = resolvePermission(s, 'p1', 'denied');
    expect(denied.permissions).toEqual([]);
    expect(denied.items.at(-1)).toMatchObject({ kind: 'decision', outcome: 'denied' });
    expect(resolvePermission(denied, 'p1', 'allowed')).toBe(denied);
    s = applySessionEvent(s, { type: 'turn_completed', isError: false });
    expect(s.busy).toBe(false);
  });

  it('folds a linked tool row into its decision and carries the result', () => {
    const request = {
      id: 'p1',
      toolName: 'Edit',
      input: {},
      toolCallId: 't1',
      canAlwaysAllow: false,
    };
    let s = applySessionEvent(initialSessionState(null), {
      type: 'tool_call',
      id: 't1',
      name: 'Edit',
      input: {},
    });
    s = applySessionEvent(s, { type: 'permission_request', request });
    s = resolvePermission(s, 'p1', 'allowed');
    expect(s.items).toHaveLength(1);
    expect(s.items[0]).toMatchObject({ kind: 'decision', outcome: 'allowed' });
    s = applySessionEvent(s, {
      type: 'tool_result',
      toolCallId: 't1',
      output: 'boom',
      isError: true,
    });
    expect(s.items).toHaveLength(1);
    expect(s.items[0]).toMatchObject({ result: { output: 'boom', isError: true } });
  });

  it('keeps a tool row that has no linked request', () => {
    const request = { id: 'p1', toolName: 'Edit', input: {}, canAlwaysAllow: false };
    let s = applySessionEvent(initialSessionState(null), {
      type: 'tool_call',
      id: 't1',
      name: 'Edit',
      input: {},
    });
    s = applySessionEvent(s, { type: 'permission_request', request });
    s = resolvePermission(s, 'p1', 'denied');
    expect(s.items.map((i) => i.kind)).toEqual(['tool', 'decision']);
  });

  it('folds still-pending requests as canceled when the turn ends', () => {
    const request = { id: 'p1', toolName: 'Edit', input: {}, canAlwaysAllow: false };
    let s = applySessionEvent(initialSessionState(null), { type: 'permission_request', request });
    s = applySessionEvent(s, { type: 'turn_completed', isError: true });
    expect(s.permissions).toEqual([]);
    expect(s.items.at(-1)).toMatchObject({ kind: 'decision', outcome: 'canceled' });
  });

  it('keeps the context use the CLI reports', () => {
    const s = applySessionEvent(initialSessionState(null), {
      type: 'context_usage',
      usedTokens: 50,
      maxTokens: 200,
    });
    expect(s.context).toEqual({ used: 50, max: 200 });
  });

  it('records errors and the permission mode from session_started', () => {
    let s = applySessionEvent(initialSessionState(null), {
      type: 'session_started',
      sessionId: 's',
      permissionMode: 'plan',
    });
    expect(s.permissionMode).toBe('plan');
    s = applySessionEvent(s, { type: 'error', message: 'boom' });
    expect(s.items[0]).toMatchObject({ kind: 'error', message: 'boom' });
  });
});
