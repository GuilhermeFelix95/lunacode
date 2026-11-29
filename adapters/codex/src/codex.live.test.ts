import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

  it('relays a real approval request and denies it', async () => {
    const session = await createCodexAdapter().startSession({
      cwd: process.cwd(),
      permissionMode: 'on-request',
    });
    try {
      const iterator = session.events()[Symbol.asyncIterator]();
      expect((await iterator.next()).value).toMatchObject({ type: 'session_started' });
      session.send(
        'Run the shell command `echo LUNA_APPROVAL_TEST` with elevated permissions, asking the user for approval first. Do not use any other tool.',
      );
      let requested = false;
      for (;;) {
        const event = await iterator.next();
        if (event.done) throw new Error('Codex session ended before the turn completed.');
        if (event.value.type === 'permission_request') {
          requested = true;
          session.respondToPermission(event.value.request.id, { behavior: 'deny' });
        }
        if (event.value.type === 'turn_completed') break;
        if (event.value.type === 'error') throw new Error('Codex reported a session error.');
      }
      expect(requested).toBe(true);
    } finally {
      session.close();
    }
  }, 90000);

  it('reads and writes local files in a non-git folder under permissionMode never', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'luna-codex-rw-'));
    writeFileSync(join(dir, 'input.txt'), 'LUNA_ORIGINAL_42', 'utf8');
    const session = await createCodexAdapter().startSession({
      cwd: dir,
      permissionMode: 'never',
    });
    try {
      const iterator = session.events()[Symbol.asyncIterator]();
      expect((await iterator.next()).value).toMatchObject({ type: 'session_started' });
      session.send(
        'Read input.txt in the current working directory. If it contains LUNA_ORIGINAL_42, create output.txt in the current working directory containing exactly LUNA_VERIFIED_42 and then reply DONE.',
      );
      let askedPermission = false;
      for (;;) {
        const event = await iterator.next();
        if (event.done) throw new Error('Codex session ended before the turn completed.');
        if (event.value.type === 'permission_request') askedPermission = true;
        if (event.value.type === 'error') throw new Error(`Codex error: ${event.value.message}`);
        if (event.value.type === 'turn_completed') {
          expect(event.value.isError).toBe(false);
          break;
        }
      }
      expect(askedPermission).toBe(false);
      expect(readFileSync(join(dir, 'output.txt'), 'utf8').trim()).toBe('LUNA_VERIFIED_42');
    } finally {
      session.close();
      try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        // Windows may briefly hold the CWD handle while codex exits.
      }
    }
  }, 120000);
});
