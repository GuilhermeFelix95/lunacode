import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { notifyIpc, playChime } = vi.hoisted(() => ({
  notifyIpc: vi.fn(async () => undefined),
  playChime: vi.fn(),
}));

vi.mock('../../ipc/luna', () => ({
  luna: { app: { notify: notifyIpc } },
}));

vi.mock('./notification-sound', () => ({
  playNotificationChime: playChime,
}));

import { useNotificationsStore } from './notifications.store';

describe('useNotificationsStore', () => {
  beforeEach(() => {
    notifyIpc.mockClear();
    playChime.mockClear();
    useNotificationsStore.setState({ soundEnabled: true, desktopEnabled: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('plays chime and sends Windows toast when window is unfocused', () => {
    vi.stubGlobal('document', { hasFocus: () => false });
    useNotificationsStore.getState().notify({
      tone: 'done',
      title: 'Luna',
      body: 'Response ready',
    });
    expect(playChime).toHaveBeenCalledWith('done');
    expect(notifyIpc).toHaveBeenCalledWith('Luna', 'Response ready');
  });

  it('skips Windows toast when focused unless forceDesktop is set, while still playing chime', () => {
    vi.stubGlobal('document', { hasFocus: () => true });
    useNotificationsStore.getState().notify({
      tone: 'attention',
      title: 'Luna',
      body: 'Approval needed',
    });
    expect(playChime).toHaveBeenCalledWith('attention');
    expect(notifyIpc).not.toHaveBeenCalled();

    useNotificationsStore.getState().notify({
      tone: 'done',
      title: 'Luna',
      body: 'Test',
      forceDesktop: true,
    });
    expect(notifyIpc).toHaveBeenCalledWith('Luna', 'Test');
  });

  it('respects disabled sound and desktop toggles', () => {
    vi.stubGlobal('document', { hasFocus: () => false });
    useNotificationsStore.getState().setSoundEnabled(false);
    useNotificationsStore.getState().setDesktopEnabled(false);
    useNotificationsStore.getState().notify({
      tone: 'error',
      title: 'Luna',
      body: 'Error',
      forceDesktop: true,
    });
    expect(playChime).not.toHaveBeenCalled();
    expect(notifyIpc).not.toHaveBeenCalled();
  });
});
