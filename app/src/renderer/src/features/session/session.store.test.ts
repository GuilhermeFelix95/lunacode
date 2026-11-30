import { beforeEach, describe, expect, it, vi } from 'vitest';

const { luna, forget } = vi.hoisted(() => ({
  luna: {
    conversationLayout: { load: vi.fn(), save: vi.fn() },
    session: {
      start: vi.fn(),
      send: vi.fn(),
      close: vi.fn(),
      setEffort: vi.fn(),
      setModel: vi.fn(),
      interrupt: vi.fn(),
    },
  },
  forget: vi.fn(),
}));

vi.mock('../../ipc/luna', () => ({ luna }));
vi.mock('../workspace/workspace.store', () => ({
  useWorkspaceStore: { getState: () => ({ forget }) },
}));

import { useSessionStore } from './session.store';

describe('session store', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    luna.conversationLayout.load.mockResolvedValue({
      sessions: [],
      activeLocalId: null,
      onboardingComplete: false,
    });
    luna.conversationLayout.save.mockResolvedValue(undefined);
    luna.session.start.mockResolvedValue(undefined);
    luna.session.send.mockResolvedValue(undefined);
    luna.session.close.mockResolvedValue(undefined);
    luna.session.setEffort.mockResolvedValue(undefined);
    useSessionStore.setState({
      sessions: {},
      activeId: null,
      initialized: false,
      onboardingComplete: false,
      initializationError: false,
      persistenceError: false,
    });
  });

  it('keeps a draft in memory until send and persists only layout metadata', async () => {
    await useSessionStore.getState().initialize();
    await useSessionStore.getState().start('codex', 'C:/work/project');

    const localId = useSessionStore.getState().activeId!;
    expect(useSessionStore.getState().sessions[localId].draft).toBe(true);
    expect(luna.session.start).not.toHaveBeenCalled();

    await useSessionStore.getState().send(localId, 'private prompt text');

    expect(luna.session.start).toHaveBeenCalledWith({
      cliId: 'codex',
      cwd: 'C:/work/project',
      localId,
    });
    expect(luna.session.send).toHaveBeenCalledWith(localId, 'private prompt text');
    expect(
      luna.conversationLayout.save.mock.calls.some(([layout]) =>
        JSON.stringify(layout).includes('private prompt text'),
      ),
    ).toBe(false);
  });

  it('preserves local IDs and project folders when restoring a session fails', async () => {
    const localId = `restore-${crypto.randomUUID()}`;
    luna.conversationLayout.load.mockResolvedValue({
      sessions: [
        {
          localId,
          cliId: 'claude',
          folder: 'C:/work/keep-this-project',
          nativeSessionId: 'native-session-1',
          interrupted: true,
        },
      ],
      activeLocalId: localId,
      onboardingComplete: true,
    });
    luna.session.start.mockRejectedValue(new Error('restore failed'));

    await useSessionStore.getState().initialize();

    const restored = useSessionStore.getState().sessions[localId];
    expect(restored).toMatchObject({
      localId,
      cliId: 'claude',
      cwd: 'C:/work/keep-this-project',
      nativeSessionId: 'native-session-1',
      interrupted: true,
      restoring: false,
      restoreError: 'restore',
    });
    expect(useSessionStore.getState().activeId).toBe(localId);
    expect(luna.session.start).toHaveBeenCalledWith({
      cliId: 'claude',
      cwd: 'C:/work/keep-this-project',
      localId,
      resumeSessionId: 'native-session-1',
    });
  });

  it('keeps the CLI fixed after the first message starts the session', async () => {
    await useSessionStore.getState().start('codex', 'C:/work/project');
    const localId = useSessionStore.getState().activeId!;

    useSessionStore.getState().changeDraftCli(localId, 'claude');
    await useSessionStore.getState().send(localId, 'start this session');
    useSessionStore.getState().changeDraftCli(localId, 'opencode');

    expect(useSessionStore.getState().sessions[localId]).toMatchObject({
      cliId: 'claude',
      draft: false,
      connected: true,
    });
    expect(luna.session.start).toHaveBeenCalledTimes(1);
    expect(luna.session.start).toHaveBeenCalledWith({
      cliId: 'claude',
      cwd: 'C:/work/project',
      localId,
    });
  });

  it('keeps existing sessions when onboarding is completed', async () => {
    const existingId = `existing-${crypto.randomUUID()}`;
    luna.conversationLayout.load.mockResolvedValue({
      sessions: [
        { localId: existingId, cliId: 'codex', folder: 'C:/work/existing', interrupted: false },
      ],
      activeLocalId: existingId,
      onboardingComplete: false,
    });
    await useSessionStore.getState().initialize();

    useSessionStore.getState().finishOnboarding('claude', 'C:/work/new');

    const state = useSessionStore.getState();
    expect(state.sessions[existingId]).toMatchObject({
      localId: existingId,
      cliId: 'codex',
      cwd: 'C:/work/existing',
    });
    expect(Object.keys(state.sessions)).toHaveLength(2);
    expect(state.onboardingComplete).toBe(true);
  });

  it('keeps the original project folder when locating a new folder fails', async () => {
    const localId = `locate-${crypto.randomUUID()}`;
    luna.conversationLayout.load.mockResolvedValue({
      sessions: [
        {
          localId,
          cliId: 'claude',
          folder: 'C:/work/original',
          nativeSessionId: 'native-session-locate',
          interrupted: false,
        },
      ],
      activeLocalId: localId,
      onboardingComplete: true,
    });
    luna.session.start.mockRejectedValue(new Error('restore failed'));
    await useSessionStore.getState().initialize();
    luna.session.start.mockRejectedValueOnce(new Error('new folder unavailable'));

    await useSessionStore.getState().locateProject(localId, 'D:/missing/project');

    expect(useSessionStore.getState().sessions[localId]).toMatchObject({
      cwd: 'C:/work/original',
      restoreError: 'restore',
      pendingFolder: undefined,
    });
  });

  it('does not send after a draft is closed while CLI startup is pending', async () => {
    await useSessionStore.getState().start('codex', 'C:/work/closing');
    const localId = useSessionStore.getState().activeId!;
    let resolveStart!: () => void;
    luna.session.start.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveStart = resolve;
      }),
    );

    const sending = useSessionStore.getState().send(localId, 'do not send after close');
    expect(luna.session.start).toHaveBeenCalledWith({
      cliId: 'codex',
      cwd: 'C:/work/closing',
      localId,
    });

    await useSessionStore.getState().close(localId);
    resolveStart();
    await sending;

    expect(useSessionStore.getState().sessions[localId]).toBeUndefined();
    expect(useSessionStore.getState().activeId).toBeNull();
    expect(luna.session.send).not.toHaveBeenCalled();
    expect(luna.session.close).toHaveBeenCalledWith(localId);
  });

  it('closing one agent keeps the others and focuses a neighbour', async () => {
    await useSessionStore.getState().initialize();
    const store = useSessionStore.getState();
    await store.start('codex', 'C:/work/same');
    const first = useSessionStore.getState().activeId!;
    await store.start('codex', 'C:/work/same');
    const second = useSessionStore.getState().activeId!;
    await store.start('codex', 'C:/work/same');
    const third = useSessionStore.getState().activeId!;
    await store.start('codex', 'C:/work/other');
    const other = useSessionStore.getState().activeId!;

    store.select(second);
    await store.close(second);
    expect(useSessionStore.getState().activeId).toBe(first);
    expect(Object.keys(useSessionStore.getState().sessions)).toEqual([first, third, other]);

    await store.close(first);
    expect(useSessionStore.getState().activeId).toBe(third);

    store.select(other);
    await store.close(third);
    expect(useSessionStore.getState().activeId).toBe(other);

    await store.close(other);
    expect(useSessionStore.getState().activeId).toBeNull();
  });

  it('keeps unsent text in memory across selection but excludes it from persistence and restore', async () => {
    await useSessionStore.getState().initialize();
    await useSessionStore.getState().start('codex', 'C:/work/one');
    const firstId = useSessionStore.getState().activeId!;
    useSessionStore.getState().setDraftText(firstId, 'unsent text for one');

    await useSessionStore.getState().start('claude', 'C:/work/two');
    const secondId = useSessionStore.getState().activeId!;
    useSessionStore.getState().setDraftText(secondId, 'unsent text for two');

    useSessionStore.getState().select(firstId);
    expect(useSessionStore.getState().sessions[firstId].draftText).toBe('unsent text for one');
    useSessionStore.getState().select(secondId);
    expect(useSessionStore.getState().sessions[secondId].draftText).toBe('unsent text for two');

    const persistedLayout = luna.conversationLayout.save.mock.calls.at(-1)?.[0];
    expect(persistedLayout).toBeDefined();
    expect(JSON.stringify(persistedLayout)).not.toContain('unsent text for one');
    expect(JSON.stringify(persistedLayout)).not.toContain('unsent text for two');

    useSessionStore.setState({
      sessions: {},
      activeId: null,
      initialized: false,
      onboardingComplete: false,
      initializationError: false,
      persistenceError: false,
    });
    luna.conversationLayout.load.mockResolvedValue(persistedLayout);
    await useSessionStore.getState().initialize();

    expect(useSessionStore.getState().sessions[firstId].draftText).toBe('');
    expect(useSessionStore.getState().sessions[secondId].draftText).toBe('');
  });

  it('marks a native idle-session error as a restore error without adding an error row', async () => {
    const localId = `idle-error-${crypto.randomUUID()}`;
    luna.conversationLayout.load.mockResolvedValue({
      sessions: [
        {
          localId,
          cliId: 'codex',
          folder: 'C:/work/idle-session',
          nativeSessionId: 'native-idle-session',
          interrupted: false,
        },
      ],
      activeLocalId: localId,
      onboardingComplete: true,
    });
    await useSessionStore.getState().initialize();
    useSessionStore.getState().handleEvent({ localId, event: { type: 'history', messages: [] } });

    useSessionStore.getState().handleEvent({
      localId,
      event: { type: 'error', message: 'transport failed' },
    });

    expect(useSessionStore.getState().sessions[localId]).toMatchObject({
      restoreError: 'restore',
      nativeSessionId: 'native-idle-session',
      cwd: 'C:/work/idle-session',
    });
    expect(useSessionStore.getState().sessions[localId].items).toEqual([]);
  });

  it('exposes persistence failures and retries saving the layout', async () => {
    const localId = `persistence-${crypto.randomUUID()}`;
    luna.conversationLayout.load.mockResolvedValue({
      sessions: [{ localId, cliId: 'codex', folder: 'C:/work/persist', interrupted: false }],
      activeLocalId: localId,
      onboardingComplete: true,
    });
    luna.conversationLayout.save.mockRejectedValueOnce(new Error('disk unavailable'));

    await useSessionStore.getState().initialize();
    await vi.waitFor(() => expect(useSessionStore.getState().persistenceError).toBe(true));

    luna.conversationLayout.save.mockResolvedValue(undefined);
    useSessionStore.getState().retryPersistence();
    await vi.waitFor(() => expect(luna.conversationLayout.save).toHaveBeenCalledTimes(2));

    expect(useSessionStore.getState().persistenceError).toBe(false);
  });

  it('clears busy on a start error before native session ID and permits retry', async () => {
    await useSessionStore.getState().start('codex', 'C:/work/start-retry');
    const localId = useSessionStore.getState().activeId!;
    let resolveFirstStart!: () => void;
    luna.session.start
      .mockReturnValueOnce(
        new Promise<void>((resolve) => {
          resolveFirstStart = resolve;
        }),
      )
      .mockResolvedValueOnce(undefined);

    const firstSend = useSessionStore.getState().send(localId, 'first attempt');
    useSessionStore.getState().handleEvent({
      localId,
      event: { type: 'error', message: 'startup failed before session ID' },
    });

    expect(useSessionStore.getState().sessions[localId]).toMatchObject({
      busy: false,
      draft: true,
      restoreError: 'restore',
    });
    expect(useSessionStore.getState().sessions[localId].items).toHaveLength(1);

    resolveFirstStart();
    await firstSend;
    await useSessionStore.getState().retryRestore(localId);
    expect(useSessionStore.getState().sessions[localId].restoreError).toBeUndefined();

    await useSessionStore.getState().send(localId, 'retry attempt');

    expect(luna.session.start).toHaveBeenCalledTimes(2);
    expect(luna.session.send).toHaveBeenCalledWith(localId, 'retry attempt');
  });

  it('updates the folder when locating a project for a draft without a native ID', async () => {
    await useSessionStore.getState().start('codex', 'C:/work/initial');
    const localId = useSessionStore.getState().activeId!;

    await useSessionStore.getState().locateProject(localId, 'D:/work/selected');

    const updated = useSessionStore.getState().sessions[localId];
    expect(updated).toMatchObject({
      cwd: 'D:/work/selected',
      draft: true,
    });
    expect(updated.nativeSessionId).toBeUndefined();
    expect(updated.restoreError).toBeUndefined();
    expect(luna.session.start).not.toHaveBeenCalled();
  });

  it('queues messages while busy and sends the next one when the turn ends', async () => {
    await useSessionStore.getState().initialize();
    await useSessionStore.getState().start('codex', 'C:/work/queue');
    const localId = useSessionStore.getState().activeId!;
    const store = useSessionStore.getState();
    store.enqueue(localId, 'first');
    store.enqueue(localId, 'second', 'wrapped second');
    expect(useSessionStore.getState().sessions[localId].queue.map((q) => q.text)).toEqual([
      'first',
      'second',
    ]);

    useSessionStore.getState().handleEvent({ localId, event: { type: 'turn_completed' } } as never);
    await vi.waitFor(() => expect(luna.session.send).toHaveBeenCalledWith(localId, 'first'));
    expect(useSessionStore.getState().sessions[localId].queue.map((q) => q.text)).toEqual([
      'second',
    ]);
  });

  it('send now moves the message to the front and interrupts the turn', async () => {
    luna.session.interrupt.mockResolvedValue(undefined);
    await useSessionStore.getState().initialize();
    await useSessionStore.getState().start('codex', 'C:/work/queue');
    const localId = useSessionStore.getState().activeId!;
    useSessionStore.getState().enqueue(localId, 'first');
    useSessionStore.getState().enqueue(localId, 'urgent');
    const urgent = useSessionStore.getState().sessions[localId].queue[1]!.id;

    await useSessionStore.getState().sendNow(localId, urgent);

    expect(luna.session.interrupt).toHaveBeenCalledWith(localId);
    expect(useSessionStore.getState().sessions[localId].queue.map((q) => q.text)).toEqual([
      'urgent',
      'first',
    ]);
    useSessionStore.getState().removeQueued(localId, urgent);
    expect(useSessionStore.getState().sessions[localId].queue.map((q) => q.text)).toEqual([
      'first',
    ]);
  });

  it('still sends the prompt if setEffort or setModel fails on start', async () => {
    await useSessionStore.getState().initialize();
    await useSessionStore.getState().start('codex', 'C:/work/resilient');
    const localId = useSessionStore.getState().activeId!;
    await useSessionStore.getState().setEffort(localId, 'high');
    await useSessionStore.getState().setModel(localId, 'gpt-5');
    luna.session.setEffort.mockRejectedValueOnce(new Error('unsupported effort'));
    luna.session.setModel.mockRejectedValueOnce(new Error('unsupported model'));

    await useSessionStore.getState().send(localId, 'run anyway');

    expect(luna.session.send).toHaveBeenCalledWith(localId, 'run anyway');
    expect(useSessionStore.getState().sessions[localId].restoreError).toBeUndefined();
  });
});
