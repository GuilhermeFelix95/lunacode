import {
  PLUGIN_API_VERSION,
  PANEL_MESSAGE_MAX,
  PluginMethod,
  PluginNotification,
  PROJECT_BRANCH_MAX,
  PROJECT_FOLDER_MAX,
  RpcError,
  STATUS_ICONS,
  STATUS_ITEMS_PER_PLUGIN_MAX,
  STATUS_ITEM_ID_MAX,
  STATUS_TEXT_MAX,
  STATUS_TOOLTIP_MAX,
  type PluginActionResult,
  type PluginContributions,
  type PluginInfo,
  type PluginInitParams,
  type PluginListResult,
  type PluginPanelPost,
  type PluginProject,
  type PluginStatusItem,
  type RpcRequest,
  type RpcResponse,
} from '@luna/shared';
import type { PluginLaunch, PluginService } from './plugin.service';

/** A running plugin process; in the app this wraps Electron's `utilityProcess`. */
export interface PluginProcess {
  postMessage(message: unknown): void;
  onMessage(listener: (message: unknown) => void): void;
  /** Fires when the process ends for any reason. */
  onExit(listener: () => void): void;
  kill(): void;
}

export type SpawnPlugin = (launch: PluginLaunch) => PluginProcess;

interface Running {
  process: PluginProcess;
  items: Map<string, PluginStatusItem>;
  /** Set when Luna stopped it on purpose, so the exit is not a failure. */
  stopping: boolean;
}

/**
 * Runs enabled plugins in their own processes and keeps what they contribute. Each plugin is
 * isolated: a crash marks only that plugin as failed. Message content is never logged.
 */
export class PluginRuntime {
  private readonly running = new Map<string, Running>();
  private readonly failed = new Set<string>();
  private project: PluginProject = { folder: null, branch: null };

  constructor(
    private readonly plugins: PluginService,
    private readonly spawn: SpawnPlugin,
    private readonly lunaVersion: string,
    private readonly onChange: () => void,
    private readonly onPanelPost: (post: PluginPanelPost) => void = () => undefined,
  ) {}

  /** Starts every enabled plugin; call once at launch. */
  async startAll(): Promise<void> {
    for (const launch of await this.plugins.launches()) this.start(launch);
  }

  async list(): Promise<PluginListResult> {
    const result = await this.plugins.list();
    if (!result.ok) return result;
    const plugins: PluginInfo[] = result.plugins.map((p) =>
      p.state === 'enabled' && this.failed.has(p.id) ? { ...p, state: 'failed' } : p,
    );
    return { ok: true, plugins };
  }

  /** Keeps a prepared install and starts the new plugin when it is enabled. */
  async confirm(stagingId: string): Promise<PluginActionResult> {
    const result = await this.plugins.confirm(stagingId);
    if (result.ok) {
      this.onChange();
      for (const launch of await this.plugins.launches()) {
        if (!this.running.has(launch.id)) this.start(launch);
      }
    }
    return result;
  }

  async setEnabled(id: string, enabled: boolean): Promise<PluginActionResult> {
    const result = await this.plugins.setEnabled(id, enabled);
    if (!result.ok) return result;
    await this.restart(id);
    return result;
  }

  async update(id: string): Promise<PluginActionResult> {
    this.stop(id);
    const result = await this.plugins.update(id);
    await this.restart(id);
    return result;
  }

  async uninstall(id: string, deleteData: boolean): Promise<PluginActionResult> {
    this.stop(id);
    const result = await this.plugins.uninstall(id, deleteData);
    if (!result.ok) await this.restart(id);
    else this.onChange();
    return result;
  }

  /** Passes a message from one of the plugin's panels to its code, if it declared that panel. */
  async panelMessage(pluginId: string, panelId: string, data: unknown): Promise<void> {
    const run = this.running.get(pluginId);
    if (!run || !isPanelData(data)) return;
    const declared = (await this.plugins.contributions()).panels;
    if (!declared.some((p) => p.pluginId === pluginId && p.id === panelId)) return;
    run.process.postMessage(notification(PluginNotification.PanelMessage, { panelId, data }));
  }

  /** Themes of every active plugin; commands only from plugins whose code is running. */
  async contributions(): Promise<PluginContributions> {
    const all = await this.plugins.contributions();
    return {
      themes: all.themes,
      commands: all.commands.filter((c) => this.running.has(c.pluginId)),
      panels: all.panels,
    };
  }

  /** Asks the plugin to run one of the commands it declared. */
  async runCommand(pluginId: string, commandId: string): Promise<void> {
    const run = this.running.get(pluginId);
    if (!run) return;
    const declared = (await this.plugins.contributions()).commands;
    if (!declared.some((c) => c.pluginId === pluginId && c.id === commandId)) return;
    run.process.postMessage(notification(PluginNotification.CommandRun, { id: commandId }));
  }

  statusItems(): PluginStatusItem[] {
    return [...this.running.values()].flatMap((r) => [...r.items.values()]);
  }

  /** Tells the plugin that the user clicked one of its status bar items. */
  statusClick(pluginId: string, itemId: string): void {
    const run = this.running.get(pluginId);
    if (!run?.items.get(itemId)?.clickable) return;
    run.process.postMessage(notification(PluginNotification.StatusBarClick, { id: itemId }));
  }

  /** Remembers the folder and branch the user is looking at and tells every running plugin. */
  setProject(folder: string | null, branch: string | null): void {
    const clean = (v: unknown, max: number): string | null =>
      typeof v === 'string' && v.length > 0 && v.length <= max ? v : null;
    const next: PluginProject = {
      folder: clean(folder, PROJECT_FOLDER_MAX),
      branch: clean(branch, PROJECT_BRANCH_MAX),
    };
    if (next.folder === null) next.branch = null;
    if (next.folder === this.project.folder && next.branch === this.project.branch) return;
    this.project = next;
    for (const run of this.running.values()) {
      run.process.postMessage(notification(PluginNotification.Project, next));
    }
  }

  /** Stops every plugin; call when the app quits. */
  stopAll(): void {
    for (const id of [...this.running.keys()]) this.stop(id, false);
  }

  private async restart(id: string): Promise<void> {
    this.stop(id);
    this.failed.delete(id);
    const launch = await this.plugins.launchOf(id);
    if (launch) this.start(launch);
    this.onChange();
  }

  private start(launch: PluginLaunch): void {
    const { id } = launch;
    this.stop(id, false);
    this.failed.delete(id);
    let process: PluginProcess;
    try {
      process = this.spawn(launch);
    } catch {
      this.failed.add(id);
      this.onChange();
      return;
    }
    const run: Running = { process, items: new Map(), stopping: false };
    this.running.set(id, run);
    process.onMessage((message) => this.handleMessage(id, run, message));
    process.onExit(() => {
      if (this.running.get(id) !== run) return;
      this.running.delete(id);
      if (!run.stopping) this.failed.add(id);
      this.onChange();
    });
    const init: PluginInitParams = {
      apiVersion: PLUGIN_API_VERSION,
      lunaVersion: this.lunaVersion,
      dataDir: launch.dataDir,
      project: this.project,
    };
    process.postMessage(notification(PluginNotification.Init, init));
    this.onChange();
  }

  private stop(id: string, notify = true): void {
    const run = this.running.get(id);
    if (!run) return;
    run.stopping = true;
    this.running.delete(id);
    run.process.kill();
    if (notify) this.onChange();
  }

  private handleMessage(id: string, run: Running, message: unknown): void {
    const request = asRequest(message);
    if (!request) {
      this.reply(run, null, RpcError.InvalidRequest, 'Not a JSON-RPC 2.0 request.');
      return;
    }
    const error = this.apply(id, run, request);
    if (request.id !== undefined) {
      if (error) this.reply(run, request.id, error.code, error.message);
      else run.process.postMessage({ jsonrpc: '2.0', id: request.id, result: null });
    }
    if (!error && request.method !== PluginMethod.PanelPost) this.onChange();
  }

  private apply(
    pluginId: string,
    run: Running,
    request: RpcRequest,
  ): { code: number; message: string } | null {
    const params = (request.params ?? {}) as Record<string, unknown>;
    if (request.method === PluginMethod.StatusBarRemove) {
      if (!isId(params['id'])) return invalidParams();
      run.items.delete(params['id']);
      return null;
    }
    if (request.method === PluginMethod.PanelPost) {
      if (!isId(params['panelId']) || !isPanelData(params['data'])) return invalidParams();
      this.onPanelPost({ pluginId, panelId: params['panelId'], data: params['data'] });
      return null;
    }
    if (request.method !== PluginMethod.StatusBarSet) {
      return { code: RpcError.MethodNotFound, message: `Unknown method ${request.method}.` };
    }
    const { id, text, tooltip, clickable, icon } = params;
    if (
      !isId(id) ||
      typeof text !== 'string' ||
      text.length === 0 ||
      text.length > STATUS_TEXT_MAX
    ) {
      return invalidParams();
    }
    if (
      tooltip !== undefined &&
      (typeof tooltip !== 'string' || tooltip.length > STATUS_TOOLTIP_MAX)
    ) {
      return invalidParams();
    }
    if (clickable !== undefined && typeof clickable !== 'boolean') return invalidParams();
    if (icon !== undefined && !(STATUS_ICONS as readonly unknown[]).includes(icon)) {
      return invalidParams();
    }
    if (!run.items.has(id) && run.items.size >= STATUS_ITEMS_PER_PLUGIN_MAX) {
      return { code: RpcError.InvalidParams, message: 'Too many status bar items.' };
    }
    run.items.set(id, {
      pluginId,
      id,
      text,
      tooltip: tooltip ?? null,
      clickable: clickable === true,
      icon: (icon as string | undefined) ?? null,
    });
    return null;
  }

  private reply(run: Running, id: RpcResponse['id'], code: number, message: string): void {
    run.process.postMessage({ jsonrpc: '2.0', id, error: { code, message } });
  }
}

const notification = (method: string, params: unknown): RpcRequest => ({
  jsonrpc: '2.0',
  method,
  params,
});

const invalidParams = (): { code: number; message: string } => ({
  code: RpcError.InvalidParams,
  message: 'Invalid parameters.',
});

const isId = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= STATUS_ITEM_ID_MAX;

function asRequest(message: unknown): RpcRequest | null {
  if (typeof message !== 'object' || message === null) return null;
  const m = message as Record<string, unknown>;
  if (m['jsonrpc'] !== '2.0' || typeof m['method'] !== 'string') return null;
  const id = m['id'];
  if (id !== undefined && typeof id !== 'string' && typeof id !== 'number') return null;
  const params = m['params'];
  if (params !== undefined && (typeof params !== 'object' || params === null)) return null;
  return { jsonrpc: '2.0', id, method: m['method'], params };
}

/** Panel messages are JSON values of bounded size. */
function isPanelData(data: unknown): boolean {
  try {
    const text = JSON.stringify(data);
    return text !== undefined && text.length <= PANEL_MESSAGE_MAX;
  } catch {
    return false;
  }
}
