import type { CliAdapter, CliSession, SessionEnvelope, SessionEvent } from '@luna/shared';
import { describe, expect, it, vi } from 'vitest';
import { AdapterRegistry } from './adapter-registry.service';
import { SessionManager } from './session-manager.service';

function fakeAdapter(events: SessionEvent[]) {
  const session: CliSession = {
    async *events() {
      yield* events;
    },
    send: vi.fn(),
    respondToPermission: vi.fn(),
    interrupt: vi.fn(() => Promise.resolve()),
    setPermissionMode: vi.fn(() => Promise.resolve()),
    setEffort: vi.fn(() => Promise.resolve()),
    listModels: vi.fn(() => Promise.resolve([])),
    setModel: vi.fn(() => Promise.resolve()),
    close: vi.fn(),
  };
  const adapter: CliAdapter = {
    id: 'fake',
    displayName: 'Fake',
    capabilities: {
      resumeSession: false,
      interrupt: true,
      switchPermissionMode: true,
      switchEffort: true,
      switchModel: true,
      alwaysAllow: false,
    },
    permissionModes: [],
    effortLevels: [],
    detect: () => Promise.resolve({ status: 'not-installed' }),
    startSession: vi.fn(() => Promise.resolve(session)),
  };
  return { adapter, session };
}

describe('SessionManager', () => {
  it('tags events with the local id and routes calls to the right session', async () => {
    const { adapter } = fakeAdapter([{ type: 'text_delta', text: 'hi' }]);
    const seen: SessionEnvelope[] = [];
    const manager = new SessionManager(new AdapterRegistry([adapter]), (e) => seen.push(e));

    const { localId } = await manager.start({ cliId: 'fake', cwd: '.' });
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toEqual({ localId, event: { type: 'text_delta', text: 'hi' } });

    // The stream ended, so the session is forgotten.
    expect(() => manager.send(localId, 'x')).toThrow('Unknown session');
  });

  it('forwards send, permission answers and close while the session is open', async () => {
    const { adapter, session } = fakeAdapter([]);
    // Keep the stream open so the session stays registered.
    session.events = () => ({
      [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined) }),
    });
    const manager = new SessionManager(new AdapterRegistry([adapter]), () => undefined);
    const { localId } = await manager.start({ cliId: 'fake', cwd: '.', permissionMode: 'plan' });

    manager.send(localId, 'hello');
    manager.respondToPermission(localId, 'r1', { behavior: 'deny' });
    manager.close(localId);

    expect(adapter.startSession).toHaveBeenCalledWith({ cwd: '.', permissionMode: 'plan' });
    expect(session.send).toHaveBeenCalledWith('hello');
    expect(session.respondToPermission).toHaveBeenCalledWith('r1', { behavior: 'deny' });
    expect(session.close).toHaveBeenCalled();
  });

  it('rejects unknown CLIs', async () => {
    const manager = new SessionManager(new AdapterRegistry([]), () => undefined);
    await expect(manager.start({ cliId: 'nope', cwd: '.' })).rejects.toThrow('Unknown CLI');
  });
});
