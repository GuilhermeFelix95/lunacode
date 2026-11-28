import { useEffect } from 'react';
import { luna } from '../../ipc/luna';
import { useGitStatus } from '../git/use-git';

/** Tells plugins which folder and branch the active session is on. Renders nothing. */
export function ProjectReporter({ cwd }: { cwd: string }) {
  const { data } = useGitStatus(cwd);
  const branch = data?.state === 'ok' ? data.branch : null;
  useEffect(() => {
    void luna.plugins.setProject(cwd, branch);
  }, [cwd, branch]);
  return null;
}
