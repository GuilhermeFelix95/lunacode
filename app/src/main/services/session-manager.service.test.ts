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
    listCommands: vi.fn(() => Promise.resolve([])),
    getUsage: vi.fn(() => Promise.resolve(null)),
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
  it('lists models for a cli without a session and closes the transient one', async () => {
    const { adapter, session } = fakeAdapter([]);
    const manager = new SessionManager(new AdapterRegistry([adapter]), () => {});
    await manager.listModelsFor('fake', '.');
    expect(session.listModels).toHaveBeenCalled();
    expect(session.close).toHaveBeenCalled();
  });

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

  it('rejects a concurrent start using the same local id', async () => {
    const { adapter, session } = fakeAdapter([]);
    let resolveStart: ((session: CliSession) => void) | undefined;
    adapter.startSession = vi.fn(
      () => new Promise<CliSession>((resolve) => (resolveStart = resolve)),
    );
    const manager = new SessionManager(new AdapterRegistry([adapter]), () => undefined);

    const starting = manager.start({ cliId: 'fake', cwd: '.', localId: 'local-1' });
    await expect(manager.start({ cliId: 'fake', cwd: '.', localId: 'local-1' })).rejects.toThrow(
      'Session already exists',
    );

    resolveStart?.(session);
    await expect(starting).resolves.toEqual({ localId: 'local-1' });
    expect(adapter.startSession).toHaveBeenCalledTimes(1);
  });

  it('closes a session whose start is cancelled before it resolves', async () => {
    const { adapter, session } = fakeAdapter([]);
    let resolveStart: ((session: CliSession) => void) | undefined;
    adapter.startSession = vi.fn(
      () => new Promise<CliSession>((resolve) => (resolveStart = resolve)),
    );
    const manager = new SessionManager(new AdapterRegistry([adapter]), () => undefined);

    const starting = manager.start({ cliId: 'fake', cwd: '.', localId: 'local-1' });
    manager.close('local-1');
    resolveStart?.(session);

    await expect(starting).rejects.toThrow('Session was closed while starting');
    expect(session.close).toHaveBeenCalledTimes(1);
    expect(() => manager.send('local-1', 'hello')).toThrow('Unknown session');
  });

  it('forwards a native session id when resuming', async () => {
    const { adapter } = fakeAdapter([]);
    const manager = new SessionManager(new AdapterRegistry([adapter]), () => undefined);

    await manager.start({
      cliId: 'fake',
      cwd: '.',
      localId: 'local-1',
      resumeSessionId: 'native-1',
    });

    expect(adapter.startSession).toHaveBeenCalledWith({ cwd: '.', resumeSessionId: 'native-1' });
  });

  it('ignores late events and stream completion from a replaced session', async () => {
    const { adapter } = fakeAdapter([]);
    const streams: Array<{
      session: CliSession;
      finish: () => void;
      started: Promise<void>;
      finished: Promise<void>;
    }> = [];
    adapter.startSession = vi.fn(() => {
      let finish!: () => void;
      let signalStarted!: () => void;
      let signalFinished!: () => void;
      const started = new Promise<void>((resolve) => {
        signalStarted = resolve;
      });
      const finished = new Promise<void>((resolve) => {
        signalFinished = resolve;
      });
      const session: CliSession = {
        async *events() {
          signalStarted();
          await new Promise<void>((resolve) => {
            finish = resolve;
          });
          yield { type: 'text_delta', text: 'old stream final event' };
          signalFinished();
        },
        send: vi.fn(),
        respondToPermission: vi.fn(),
        interrupt: vi.fn(() => Promise.resolve()),
        setPermissionMode: vi.fn(() => Promise.resolve()),
        setEffort: vi.fn(() => Promise.resolve()),
        listCommands: vi.fn(() => Promise.resolve([])),
        getUsage: vi.fn(() => Promise.resolve(null)),
        listModels: vi.fn(() => Promise.resolve([])),
        setModel: vi.fn(() => Promise.resolve()),
        close: vi.fn(),
      };
      streams.push({ session, finish: () => finish(), started, finished });
      return Promise.resolve(session);
    });
    const seen: SessionEnvelope[] = [];
    const manager = new SessionManager(new AdapterRegistry([adapter]), (envelope) =>
      seen.push(envelope),
    );

    await manager.start({ cliId: 'fake', cwd: '.', localId: 'local-1' });
    const oldStream = streams[0];
    await oldStream.started;
    manager.close('local-1');
    await manager.start({ cliId: 'fake', cwd: '.', localId: 'local-1' });
    const newStream = streams[1];
    await newStream.started;

    oldStream.finish();
    await oldStream.finished;

    manager.send('local-1', 'new session is still registered');
    expect(newStream.session.send).toHaveBeenCalledWith('new session is still registered');
    expect(seen).toEqual([]);
  });

  it('claims a pre-warmed spare session on start without spawning again', async () => {
    const { adapter, session } = fakeAdapter([]);
    session.events = () => ({
      [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined) }),
    });
    const manager = new SessionManager(new AdapterRegistry([adapter]), () => undefined);

    manager.warm({ cliId: 'fake', cwd: '.', localId: 'draft-1' });
    await vi.waitFor(() => expect(adapter.startSession).toHaveBeenCalledTimes(1));

    const started = await manager.start({ cliId: 'fake', cwd: '.', localId: 'draft-1' });
    expect(started).toEqual({ localId: 'draft-1' });
    expect(adapter.startSession).toHaveBeenCalledTimes(1);
  });

  it('deduplicates and caches listModelsFor and reuses a live session', async () => {
    const { adapter, session } = fakeAdapter([]);
    session.events = () => ({
      [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined) }),
    });
    const manager = new SessionManager(new AdapterRegistry([adapter]), () => undefined);

    await Promise.all([manager.listModelsFor('fake', '.'), manager.listModelsFor('fake', '.')]);
    expect(adapter.startSession).toHaveBeenCalledTimes(1);
    expect(session.listModels).toHaveBeenCalledTimes(1);
    expect(session.close).toHaveBeenCalledTimes(1);

    // Cached call does not spawn again.
    await manager.listModelsFor('fake', '.');
    expect(adapter.startSession).toHaveBeenCalledTimes(1);
  });
});
