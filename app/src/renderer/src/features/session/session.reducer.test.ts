import { describe, expect, it } from 'vitest';
import {
  addUserMessage,
  applySessionEvent,
  initialSessionState,
  removePermission,
} from './session.reducer';

describe('session reducer', () => {
  it('replaces streamed text with the final assistant message', () => {
    let s = addUserMessage(initialSessionState('default'), 'hi');
    s = applySessionEvent(s, { type: 'text_delta', text: 'Hel' });
    s = applySessionEvent(s, { type: 'text_delta', text: 'lo' });
    expect(s.streaming).toBe('Hello');
    s = applySessionEvent(s, { type: 'message', id: 'm1', text: 'Hello' });
    expect(s.streaming).toBe('');
    expect(s.items.map((i) => i.kind)).toEqual(['user', 'assistant']);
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
    expect(removePermission(s, 'p1').permissions).toEqual([]);
    s = applySessionEvent(s, { type: 'turn_completed', isError: false });
    expect(s.busy).toBe(false);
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
