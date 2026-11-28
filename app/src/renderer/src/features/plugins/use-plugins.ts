import { useQuery, useQueryClient } from '@tanstack/react-query';
import { luna } from '../../ipc/luna';

const key = ['plugins', 'list'];
const draftsKey = ['plugins', 'drafts'];

export function usePlugins() {
  return useQuery({ queryKey: key, queryFn: () => luna.plugins.list() });
}

/** Folders an agent wrote into the plugins directory that are not installed yet. */
export function usePluginDrafts() {
  return useQuery({
    queryKey: draftsKey,
    queryFn: () => luna.plugins.drafts(),
    refetchInterval: 3000,
  });
}

/** Returns a function that reloads the installed list and the detected folders after a change. */
export function useRefreshPlugins(): () => Promise<void> {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: key }),
      client.invalidateQueries({ queryKey: draftsKey }),
    ]);
  };
}
