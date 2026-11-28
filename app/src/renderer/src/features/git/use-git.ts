import { useQuery, useQueryClient } from '@tanstack/react-query';
import { luna } from '../../ipc/luna';

const REFRESH_MS = 3000;

/** Repository state of a session folder; refreshed so changes made by the CLI show up. */
export function useGitStatus(root: string) {
  return useQuery({
    queryKey: ['git', 'status', root],
    queryFn: () => luna.git.status(root),
    refetchInterval: REFRESH_MS,
  });
}

export function useGitBranches(root: string, enabled: boolean) {
  return useQuery({
    queryKey: ['git', 'branches', root],
    queryFn: () => luna.git.branches(root),
    enabled,
    refetchInterval: REFRESH_MS,
  });
}

export function useGitWorktrees(root: string, enabled: boolean) {
  return useQuery({
    queryKey: ['git', 'worktrees', root],
    queryFn: () => luna.git.worktrees(root),
    enabled,
    refetchInterval: REFRESH_MS,
  });
}

/** Refreshes every git query after an action that changed the repository. */
export function useRefreshGit(): () => Promise<void> {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['git'] });
}
