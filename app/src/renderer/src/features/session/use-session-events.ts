import { useEffect } from 'react';
import { luna } from '../../ipc/luna';
import { useSessionStore } from './session.store';

/** Subscribes once to main-process session events and feeds the store. */
export function useSessionEvents(): void {
  useEffect(() => luna.session.onEvent((e) => useSessionStore.getState().handleEvent(e)), []);
}
