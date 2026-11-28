import { pathToFileURL } from 'node:url';

export interface TrustedOrigins {
  /** True when `url` belongs to the renderer shipped with the app. */
  isTrusted(url: string): boolean;
}

export interface TrustedOriginsOptions {
  /** Vite dev server URL, only defined during development. */
  devServerUrl?: string | undefined;
}

export function createTrustedOrigins({ devServerUrl }: TrustedOriginsOptions): TrustedOrigins {
  const devOrigin = devServerUrl ? new URL(devServerUrl).origin : undefined;
  const fileOrigin = pathToFileURL('/').protocol;

  return {
    isTrusted(url) {
      try {
        const parsed = new URL(url);
        if (devOrigin) return parsed.origin === devOrigin;
        return parsed.protocol === fileOrigin;
      } catch {
        return false;
      }
    },
  };
}
