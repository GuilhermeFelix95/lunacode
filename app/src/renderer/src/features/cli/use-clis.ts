import { useQuery } from '@tanstack/react-query';
import { luna } from '../../ipc/luna';

export function useClis() {
  return useQuery({ queryKey: ['cli', 'list'], queryFn: () => luna.cli.list() });
}
