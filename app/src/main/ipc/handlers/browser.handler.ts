import { IpcChannel } from '@luna/shared';
import type { TrustedOrigins } from '../../security/trusted-origins';
import type { IpcServices } from '..';
import { handle } from '../registry';

export function registerBrowserHandlers(
  { browser, browserAgent }: IpcServices,
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.BrowserShow, trusted, (r) => browser.show(r.cwd, r.bounds));
  handle(IpcChannel.BrowserBounds, trusted, (r) => browser.setBounds(r.cwd, r.bounds));
  handle(IpcChannel.BrowserNavigate, trusted, (r) => browser.navigate(r.cwd, r.url));
  handle(IpcChannel.BrowserNav, trusted, (r) => browser.nav(r.cwd, r.action));
  handle(IpcChannel.BrowserHide, trusted, (r) => browser.hide(r.cwd));
  handle(IpcChannel.BrowserTab, trusted, (r) => browser.tab(r.cwd, r.action, r.id, r.url));
  handle(IpcChannel.BrowserAgentGet, trusted, () => browserAgent.get());
  handle(IpcChannel.BrowserAgentSet, trusted, (r) => browserAgent.set(r.enabled));
}
