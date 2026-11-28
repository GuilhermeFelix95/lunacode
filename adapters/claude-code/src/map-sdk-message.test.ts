import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { describe, expect, it } from 'vitest';
import { mapSdkMessage } from './map-sdk-message';

const msg = (value: unknown) => value as SDKMessage;

describe('mapSdkMessage', () => {
  it('maps init to session_started', () => {
    expect(
      mapSdkMessage(
        msg({
          type: 'system',
          subtype: 'init',
          session_id: 's1',
          permissionMode: 'default',
          claude_code_version: '2.1.0',
        }),
      ),
    ).toEqual([
      { type: 'session_started', sessionId: 's1', permissionMode: 'default', cliVersion: '2.1.0' },
    ]);
  });

  it('maps text deltas and ignores subagent streams', () => {
    const delta = { type: 'content_block_delta', delta: { type: 'text_delta', text: 'hi' } };
    expect(
      mapSdkMessage(msg({ type: 'stream_event', event: delta, parent_tool_use_id: null })),
    ).toEqual([{ type: 'text_delta', text: 'hi' }]);
    expect(
      mapSdkMessage(msg({ type: 'stream_event', event: delta, parent_tool_use_id: 't' })),
    ).toEqual([]);
  });

  it('maps assistant text and tool_use blocks', () => {
    const events = mapSdkMessage(
      msg({
        type: 'assistant',
        uuid: 'u1',
        parent_tool_use_id: null,
        message: {
          content: [
            { type: 'text', text: 'Reading' },
            { type: 'tool_use', id: 't1', name: 'Read', input: { path: 'a.ts' } },
          ],
        },
      }),
    );
    expect(events).toEqual([
      { type: 'message', id: 'u1', text: 'Reading' },
      { type: 'tool_call', id: 't1', name: 'Read', input: { path: 'a.ts' } },
    ]);
  });

  it('maps tool_result blocks from user messages', () => {
    expect(
      mapSdkMessage(
        msg({
          type: 'user',
          message: {
            content: [
              { type: 'tool_result', tool_use_id: 't1', content: [{ type: 'text', text: 'ok' }] },
            ],
          },
        }),
      ),
    ).toEqual([{ type: 'tool_result', toolCallId: 't1', output: 'ok', isError: false }]);
  });

  it('maps results, adding an error event for failures', () => {
    const ok = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      total_cost_usd: 0.1,
      duration_ms: 5,
    };
    expect(mapSdkMessage(msg(ok))).toEqual([
      { type: 'turn_completed', isError: false, costUsd: 0.1, durationMs: 5 },
    ]);
    const failed = {
      ...ok,
      subtype: 'error_max_turns',
      is_error: true,
      errors: ['too many turns'],
    };
    expect(mapSdkMessage(msg(failed))).toEqual([
      { type: 'error', message: 'too many turns' },
      { type: 'turn_completed', isError: true, costUsd: 0.1, durationMs: 5 },
    ]);
  });
});
