import { BrowserWindow, session, WebContentsView } from 'electron';
import type { BrowserBounds, BrowserNavAction } from '@luna/shared';
import type { BrowserViewHandle, ViewState } from '../services/browser.service';

const isWeb = (url: string): boolean => /^https?:\/\//i.test(url);

/**
 * A page drawn over the main window. It is sandboxed, has its own cookie partition and
 * can only reach http(s); permissions and downloads are refused.
 */
export function createBrowserView(window: BrowserWindow, partition: string): BrowserViewHandle {
  const ses = session.fromPartition(partition);
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', (event) => event.preventDefault());

  const view = new WebContentsView({
    webPreferences: { partition, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  const contents = view.webContents;
  window.contentView.addChildView(view);

  let failed = false;
  let attached = false;
  let pendingScroll = 0;
  let dialogs: string[] = [];
  let acceptDialogs = true;
  let listener: () => void = () => undefined;
  const notify = (): void => listener();

  contents.on('will-navigate', (event, url) => {
    if (!isWeb(url)) event.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (isWeb(url)) void contents.loadURL(url);
    return { action: 'deny' };
  });
  contents.on('did-start-navigation', (_event, _url, _inPlace, isMainFrame) => {
    if (isMainFrame) failed = false;
  });
  contents.on('did-fail-load', (_event, code, _desc, _url, isMainFrame) => {
    // -3 is a navigation that another one replaced, not a failure.
    if (isMainFrame && code !== -3) failed = true;
    notify();
  });
  contents.on('did-finish-load', () => {
    if (pendingScroll > 0) void contents.executeJavaScript(`window.scrollTo(0, ${pendingScroll})`);
    pendingScroll = 0;
  });
  contents.on('did-start-loading', notify);
  contents.on('did-stop-loading', notify);
  contents.on('did-navigate', notify);
  contents.on('did-navigate-in-page', notify);
  contents.on('page-title-updated', notify);

  return {
    load: (url) => {
      void contents.loadURL(url).catch(() => undefined);
    },
    setBounds: (bounds: BrowserBounds) =>
      view.setBounds({
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.max(0, Math.round(bounds.width)),
        height: Math.max(0, Math.round(bounds.height)),
      }),
    navigate: (action: BrowserNavAction) => {
      if (action === 'back') contents.navigationHistory.goBack();
      else if (action === 'forward') contents.navigationHistory.goForward();
      else contents.reload();
    },
    state: (): ViewState => ({
      url: contents.getURL(),
      title: contents.getTitle(),
      canGoBack: contents.navigationHistory.canGoBack(),
      canGoForward: contents.navigationHistory.canGoForward(),
      loading: contents.isLoading(),
      failed,
    }),
    getScroll: async () => {
      const y: unknown = await contents.executeJavaScript('window.scrollY');
      return typeof y === 'number' ? Math.round(y) : 0;
    },
    setScroll: (y) => {
      pendingScroll = y;
    },
    onChange: (next) => {
      listener = next;
    },
    cdp: async (method, params) => {
      if (!attached) {
        contents.debugger.attach('1.3');
        attached = true;
        // A native dialog would freeze the page and every command after it: answer it here.
        contents.debugger.on('message', (_event, method, params: Record<string, unknown>) => {
          if (method !== 'Page.javascriptDialogOpening') return;
          dialogs.push(
            `${String(params['type'])} "${String(params['message'])}" (${acceptDialogs ? 'accepted' : 'dismissed'})`,
          );
          const promptText =
            typeof params['defaultPrompt'] === 'string' ? params['defaultPrompt'] : '';
          void contents.debugger
            .sendCommand('Page.handleJavaScriptDialog', { accept: acceptDialogs, promptText })
            .catch(() => undefined);
        });
        await contents.debugger.sendCommand('Page.enable');
      }
      return contents.debugger.sendCommand(method, params);
    },
    setDialogAnswer: (accept) => {
      acceptDialogs = accept;
    },
    takeDialogs: () => {
      const taken = dialogs;
      dialogs = [];
      return taken;
    },
    screenshot: async () => (await contents.capturePage()).toPNG().toString('base64'),
    destroy: () => {
      listener = () => undefined;
      if (attached && contents.debugger.isAttached()) contents.debugger.detach();
      if (!window.isDestroyed()) window.contentView.removeChildView(view);
      contents.close();
    },
  };
}
