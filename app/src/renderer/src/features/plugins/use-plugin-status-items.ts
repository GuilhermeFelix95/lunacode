import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { luna } from '../../ipc/luna';

const key = ['plugins', 'status-items'];

/** Status bar items contributed by running plugins; reloads when main reports a change. */
export function usePluginStatusItems() {
  const client = useQueryClient();
  useEffect(
    () =>
      luna.plugins.onChanged(() => {
        void client.invalidateQueries({ queryKey: key });
        void client.invalidateQueries({ queryKey: ['plugins', 'list'] });
        void client.invalidateQueries({ queryKey: ['plugins', 'contributions'] });
      }),
    [client],
  );
  return useQuery({ queryKey: key, queryFn: () => luna.plugins.statusItems() });
}
