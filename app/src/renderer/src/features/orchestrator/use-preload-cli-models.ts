import { useEffect, useRef } from 'react';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { useOrchestratorStore } from './orchestrator.store';

/** Preloads available models for every installed CLI on Luna boot so Orchestrator setup is instant. */
export function usePreloadCliModels(): void {
  const { data: clis } = useClis();
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !clis || clis.length === 0) return;
    const installed = clis.filter((c) => c.detection.status === 'installed');
    if (installed.length === 0) return;
    started.current = true;
    void luna.workspace
      .defaultFolder()
      .then((cwd) => {
        const preload = useOrchestratorStore.getState().preloadModels;
        for (const cli of installed) void preload(cli.id, cwd);
      })
      .catch(() => undefined);
  }, [clis]);
}
