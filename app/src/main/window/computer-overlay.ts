import { BrowserWindow, globalShortcut, screen } from 'electron';

const STOP_URL = 'luna-stop://now';
const SHORTCUT = 'CommandOrControl+Alt+Escape';

const BORDER_HTML = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;height:100%;background:transparent;overflow:hidden}
.frame{position:fixed;inset:0;border:4px solid #7c5cff;box-sizing:border-box;
 box-shadow:inset 0 0 28px 6px rgba(124,92,255,.55);animation:pulse 1.6s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:.45}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){.frame{animation:none}}
</style><div class="frame"></div>`;

const BAR_HTML = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;height:100%;background:transparent;overflow:hidden;font:13px system-ui,sans-serif}
.bar{display:flex;align-items:center;gap:12px;height:100%;box-sizing:border-box;padding:0 8px 0 16px;
 background:#1c1a2b;color:#f2f0ff;border:1px solid #7c5cff;border-radius:22px}
span{flex:1;white-space:nowrap}
a{background:#e5484d;color:#fff;text-decoration:none;font-weight:600;padding:6px 14px;border-radius:16px}
a:hover{background:#f2555a}
</style><div class="bar"><span>Luna is controlling this computer</span><a href="${STOP_URL}">Stop</a></div>`;

function overlayWindow(
  bounds: Electron.Rectangle,
  html: string,
  clickThrough: boolean,
): BrowserWindow {
  const win = new BrowserWindow({
    ...bounds,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  // Keeps the overlay out of the screenshots the agent takes.
  win.setContentProtection(true);
  if (clickThrough) win.setIgnoreMouseEvents(true);
  void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  return win;
}

/**
 * What the user sees while an agent controls the computer: an animated border around the main
 * screen, a Stop button and the Ctrl+Alt+Esc shortcut. Nothing here captures the mouse except Stop.
 */
export function createComputerOverlay(onStop: () => void): { show(): void; hide(): void } {
  let border: BrowserWindow | null = null;
  let bar: BrowserWindow | null = null;

  const hide = (): void => {
    globalShortcut.unregister(SHORTCUT);
    for (const win of [border, bar]) if (win && !win.isDestroyed()) win.destroy();
    border = null;
    bar = null;
  };

  const show = (): void => {
    if (border) return;
    const { bounds } = screen.getPrimaryDisplay();
    border = overlayWindow(bounds, BORDER_HTML, true);
    const width = 300;
    bar = overlayWindow(
      { x: bounds.x + Math.round((bounds.width - width) / 2), y: bounds.y + 12, width, height: 44 },
      BAR_HTML,
      false,
    );
    bar.webContents.on('will-navigate', (event, url) => {
      event.preventDefault();
      if (url === STOP_URL) onStop();
    });
    border.showInactive();
    bar.showInactive();
    // A taken shortcut only loses the keyboard way out; the Stop button still works.
    globalShortcut.register(SHORTCUT, onStop);
  };

  return { show, hide };
}
