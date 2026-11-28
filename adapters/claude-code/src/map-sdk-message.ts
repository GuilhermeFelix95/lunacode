import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import type { SessionEvent } from '@luna/shared';

function toolResultText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((block: { type?: string; text?: string }) =>
      block.type === 'text' ? (block.text ?? '') : '',
    )
    .join('');
}

/** Pure translation of one SDK message into normalized session events. */
export function mapSdkMessage(msg: SDKMessage): SessionEvent[] {
  switch (msg.type) {
    case 'system':
      return msg.subtype === 'init'
        ? [
            {
              type: 'session_started',
              sessionId: msg.session_id,
              permissionMode: msg.permissionMode,
              cliVersion: msg.claude_code_version,
            },
          ]
        : [];

    case 'stream_event': {
      if (msg.parent_tool_use_id) return [];
      const { event } = msg;
      return event.type === 'content_block_delta' && event.delta.type === 'text_delta'
        ? [{ type: 'text_delta', text: event.delta.text }]
        : [];
    }

    case 'assistant': {
      const events: SessionEvent[] = [];
      const text = msg.message.content
        .map((block) => (block.type === 'text' ? block.text : ''))
        .join('');
      if (text && !msg.parent_tool_use_id) events.push({ type: 'message', id: msg.uuid, text });
      for (const block of msg.message.content) {
        if (block.type === 'tool_use') {
          events.push({
            type: 'tool_call',
            id: block.id,
            name: block.name,
            input: (block.input ?? {}) as Record<string, unknown>,
          });
        }
      }
      return events;
    }

    case 'user': {
      const { content } = msg.message;
      if (!Array.isArray(content)) return [];
      return content.flatMap((block): SessionEvent[] =>
        block.type === 'tool_result'
          ? [
              {
                type: 'tool_result',
                toolCallId: block.tool_use_id,
                output: toolResultText(block.content),
                isError: block.is_error === true,
              },
            ]
          : [],
      );
    }

    case 'result': {
      const events: SessionEvent[] = [];
      if (msg.subtype !== 'success') {
        events.push({ type: 'error', message: msg.errors.join('; ') || msg.subtype });
      }
      events.push({
        type: 'turn_completed',
        isError: msg.is_error,
        costUsd: msg.total_cost_usd,
        durationMs: msg.duration_ms,
      });
      return events;
    }

    default:
      return [];
  }
}
