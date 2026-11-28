import { describe, expect, it } from 'vitest';
import { createCodexAdapter } from './codex.adapter';

describe.skipIf(process.env['LUNA_CODEX_LIVE_TEST'] !== '1')('installed Codex', () => {
  it('starts a session using the executable on PATH', async () => {
    const adapter = createCodexAdapter();
    const detection = await adapter.detect();
    expect(detection.status).toBe('installed');
    const session = await adapter.startSession({ cwd: process.cwd() });
    try {
      const iterator = session.events()[Symbol.asyncIterator]();
      const first = await iterator.next();
      expect(first.value).toMatchObject({ type: 'session_started' });
      session.send('Reply with OK only. Do not use tools.');
      let sawMessage = false;
      for (;;) {
        const event = await iterator.next();
        if (event.done) throw new Error('Codex session ended before the turn completed.');
        if (event.value.type === 'message' && event.value.text.trim()) sawMessage = true;
        if (event.value.type === 'error') throw new Error('Codex reported a session error.');
        if (event.value.type === 'turn_completed') {
          expect(event.value.isError).toBe(false);
          expect(sawMessage).toBe(true);
          break;
        }
      }
    } finally {
      session.close();
    }
  }, 90000);
});
