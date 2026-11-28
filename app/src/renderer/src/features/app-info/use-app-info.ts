import { useQuery } from '@tanstack/react-query';
import { luna } from '../../ipc/luna';

export function useAppInfo() {
  return useQuery({ queryKey: ['app', 'info'], queryFn: () => luna.app.getInfo() });
}
