import { shell, type WebContents } from 'electron';
import type { TrustedOrigins } from './trusted-origins';

/** Blocks in-app navigation to untrusted origins and new windows. */
export function applyNavigationGuards(contents: WebContents, trusted: TrustedOrigins): void {
  contents.on('will-navigate', (event, url) => {
    if (!trusted.isTrusted(url)) event.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
}
