import { useQuery, useQueryClient } from '@tanstack/react-query';
import { luna } from '../../ipc/luna';

const key = ['plugins', 'list'];

export function usePlugins() {
  return useQuery({ queryKey: key, queryFn: () => luna.plugins.list() });
}

/** Returns a function that reloads the installed list after a change. */
export function useRefreshPlugins(): () => Promise<void> {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: key });
}
