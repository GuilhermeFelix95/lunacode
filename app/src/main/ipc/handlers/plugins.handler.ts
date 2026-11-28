import { IpcChannel } from '@luna/shared';
import type { TrustedOrigins } from '../../security/trusted-origins';
import type { IpcServices } from '..';
import { handle } from '../registry';

export function registerPluginsHandlers(
  { plugins, pluginRuntime }: IpcServices,
  trusted: TrustedOrigins,
): void {
  handle(IpcChannel.PluginsList, trusted, () => pluginRuntime.list());
  handle(IpcChannel.PluginsDrafts, trusted, () => plugins.drafts());
  handle(IpcChannel.PluginsPrepare, trusted, (r) => plugins.prepare(r.source, r.ref, r.opId));
  handle(IpcChannel.PluginsConfirm, trusted, (r) => pluginRuntime.confirm(r.stagingId));
  handle(IpcChannel.PluginsCancel, trusted, (r) => plugins.cancel(r));
  handle(IpcChannel.PluginsSetEnabled, trusted, (r) => pluginRuntime.setEnabled(r.id, r.enabled));
  handle(IpcChannel.PluginsUpdate, trusted, (r) => pluginRuntime.update(r.id));
  handle(IpcChannel.PluginsCheckUpdates, trusted, () => plugins.checkUpdates());
  handle(IpcChannel.PluginsUninstall, trusted, (r) => pluginRuntime.uninstall(r.id, r.deleteData));
  handle(IpcChannel.PluginsStatusItems, trusted, () => pluginRuntime.statusItems());
  handle(IpcChannel.PluginsContributions, trusted, () => pluginRuntime.contributions());
  handle(IpcChannel.PluginsRunCommand, trusted, (r) =>
    pluginRuntime.runCommand(r.pluginId, r.commandId),
  );
  handle(IpcChannel.PluginsSetProject, trusted, (r) =>
    pluginRuntime.setProject(r.folder, r.branch),
  );
  handle(IpcChannel.PluginsPanelMessage, trusted, (r) =>
    pluginRuntime.panelMessage(r.pluginId, r.panelId, r.data),
  );
  handle(IpcChannel.PluginsStatusClick, trusted, (r) =>
    pluginRuntime.statusClick(r.pluginId, r.itemId),
  );
}
