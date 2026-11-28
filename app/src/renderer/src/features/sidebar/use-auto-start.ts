import { useEffect } from 'react';
import { useClis } from '../cli/use-clis';
import { useSessionStore } from '../session/session.store';
import { useStartSession } from './use-start-session';

/** Once per launch (also under StrictMode's double effect), so closing every session stays closed. */
let started = false;

/**
 * On launch, opens a session in Luna's default folder with the first CLI that is installed and
 * logged in. With none logged in, the empty state is shown instead.
 */
export function useAutoStart(): void {
  const { data } = useClis();
  const startWith = useStartSession();

  useEffect(() => {
    if (started || !data) return;
    started = true;
    if (Object.keys(useSessionStore.getState().sessions).length > 0) return;
    const cli = data.find(
      (c) => c.detection.status !== 'not-installed' && c.detection.auth === 'logged-in',
    );
    if (cli) void startWith(cli, false);
  }, [data, startWith]);
}
