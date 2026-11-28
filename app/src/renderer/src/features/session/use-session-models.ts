import { useQuery } from '@tanstack/react-query';
import type { ModelInfo } from '@luna/shared';
import { luna } from '../../ipc/luna';
import type { SessionEntry } from './session.store';

/** Models of a session's agent; a draft has no process yet, so it asks by agent and folder. */
export function useSessionModels(session: SessionEntry, enabled: boolean) {
  return useQuery<ModelInfo[]>({
    queryKey: session.draft
      ? ['cli', session.cliId, session.cwd, 'models']
      : ['session', session.localId, 'models'],
    queryFn: () =>
      session.draft
        ? luna.session.listModelsFor(session.cliId, session.cwd)
        : luna.session.listModels(session.localId),
    enabled,
    staleTime: Infinity,
  });
}
