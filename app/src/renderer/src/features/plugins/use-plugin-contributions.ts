import { useQuery } from '@tanstack/react-query';
import { luna } from '../../ipc/luna';

export const contributionsKey = ['plugins', 'contributions'];

/** Themes and commands from active plugins; reloaded when main reports a plugin change. */
export function usePluginContributions() {
  return useQuery({ queryKey: contributionsKey, queryFn: () => luna.plugins.contributions() });
}
