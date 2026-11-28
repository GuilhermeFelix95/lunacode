import type { WebPreferences } from 'electron';

/** Hardened defaults for every renderer; never relax these per window. */
export function secureWebPreferences(preload: string): WebPreferences {
  return {
    preload,
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    webSecurity: true,
  };
}
