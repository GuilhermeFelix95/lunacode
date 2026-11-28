import { IpcChannel } from '@luna/shared';
import type { TrustedOrigins } from '../../security/trusted-origins';
import type { IpcServices } from '..';
import { handle } from '../registry';

export function registerPluginsHandlers({ plugins }: IpcServices, trusted: TrustedOrigins): void {
  handle(IpcChannel.PluginsList, trusted, () => plugins.list());
  handle(IpcChannel.PluginsPrepare, trusted, (r) => plugins.prepare(r.source, r.ref, r.opId));
  handle(IpcChannel.PluginsConfirm, trusted, (r) => plugins.confirm(r.stagingId));
  handle(IpcChannel.PluginsCancel, trusted, (r) => plugins.cancel(r));
  handle(IpcChannel.PluginsSetEnabled, trusted, (r) => plugins.setEnabled(r.id, r.enabled));
  handle(IpcChannel.PluginsUpdate, trusted, (r) => plugins.update(r.id));
  handle(IpcChannel.PluginsUninstall, trusted, (r) => plugins.uninstall(r.id, r.deleteData));
}
