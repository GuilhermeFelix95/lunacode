import { session } from 'electron';
import { PLUGIN_ASSET_SCHEME } from '@luna/shared';

const PLUGIN = `${PLUGIN_ASSET_SCHEME}:`;

export function buildCsp({ isDev }: { isDev: boolean }): string {
  const directives = isDev
    ? [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        `style-src 'self' 'unsafe-inline' ${PLUGIN}`,
        "connect-src 'self' ws:",
      ]
    : [
        "default-src 'self'",
        "script-src 'self'",
        `style-src 'self' 'unsafe-inline' ${PLUGIN}`,
        "connect-src 'self'",
      ];
  return [
    ...directives,
    `frame-src ${PLUGIN} http://127.0.0.1:*`,
    "worker-src 'self' blob:",
    `font-src 'self' data: ${PLUGIN}`,
    `img-src 'self' data: ${PLUGIN}`,
    "object-src 'none'",
    "base-uri 'none'",
  ].join('; ');
}

export function applyCsp({ isDev }: { isDev: boolean }): void {
  const policy = buildCsp({ isDev });
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    if (/^http:\/\/127\.0\.0\.1:\d+\/preview\//.test(details.url)) {
      callback({ responseHeaders: details.responseHeaders });
      return;
    }
    callback({
      responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [policy] },
    });
  });
}
