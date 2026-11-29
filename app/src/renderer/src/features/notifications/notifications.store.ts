import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { luna } from '../../ipc/luna';
import { playNotificationChime, type NotificationTone } from './notification-sound';

export interface NotificationTrigger {
  tone: NotificationTone;
  title: string;
  body: string;
  /** When true, always shows the Windows toast even if Luna is currently focused (e.g. Test button). */
  forceDesktop?: boolean;
}

interface NotificationsState {
  soundEnabled: boolean;
  desktopEnabled: boolean;
  setSoundEnabled(enabled: boolean): void;
  setDesktopEnabled(enabled: boolean): void;
  notify(trigger: NotificationTrigger): void;
}

export const useNotificationsStore = create<NotificationsState>()(
  persist(
    (set, get) => ({
      soundEnabled: true,
      desktopEnabled: true,
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      setDesktopEnabled: (desktopEnabled) => set({ desktopEnabled }),
      notify: ({ tone, title, body, forceDesktop }) => {
        const { soundEnabled, desktopEnabled } = get();
        if (soundEnabled) {
          playNotificationChime(tone);
        }
        const unfocused = typeof document !== 'undefined' ? !document.hasFocus() : true;
        if (desktopEnabled && (forceDesktop || unfocused)) {
          void luna.app.notify(title, body).catch(() => undefined);
        }
      },
    }),
    { name: 'luna-notifications' },
  ),
);
