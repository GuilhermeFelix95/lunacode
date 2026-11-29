import { BrowserWindow, globalShortcut, screen } from 'electron';
import type { PointerEvent } from '../services/computer-control.service';

const STOP_URL = 'luna-stop://now';
const SHORTCUT = 'CommandOrControl+Alt+Escape';

const BORDER_HTML = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;height:100%;background:transparent;overflow:hidden}
.frame{position:fixed;inset:0;border:4px solid #7c5cff;box-sizing:border-box;
 box-shadow:inset 0 0 28px 6px rgba(124,92,255,.55);animation:pulse 1.6s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:.45}50%{opacity:1}}
.ptr{position:fixed;left:0;top:0;opacity:0;z-index:2;pointer-events:none;transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s;
 filter:drop-shadow(0 3px 5px rgba(0,0,0,.45))}
.ptr svg{display:block;transform-origin:7px 5px;transition:transform .12s}
.ptr.down svg{transform:scale(.82)}
.ptr b{position:absolute;left:44px;top:52px;font:600 13px system-ui,sans-serif;color:#fff;background:#7c5cff;
 padding:2px 8px;border-radius:9px;white-space:nowrap}
.halo{position:fixed;left:0;top:0;width:76px;height:76px;margin:-38px 0 0 -38px;border-radius:50%;opacity:0;pointer-events:none;
 transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s;border:3px solid #a48bff;
 background:radial-gradient(circle,rgba(124,92,255,.38) 0,rgba(124,92,255,.14) 60%,rgba(124,92,255,0) 72%);
 box-shadow:0 0 18px 4px rgba(124,92,255,.7);animation:halo 1.2s ease-in-out infinite}
@keyframes halo{0%,100%{box-shadow:0 0 14px 2px rgba(124,92,255,.55)}50%{box-shadow:0 0 26px 8px rgba(164,139,255,.9)}}
.ring{position:fixed;left:0;top:0;width:56px;height:56px;margin:-28px 0 0 -28px;border:2px solid #b9a6ff;border-radius:50%;
 opacity:0;pointer-events:none}
.ring.go{animation:ring .5s ease-out}
@keyframes ring{from{opacity:.95;transform:translate(var(--x),var(--y)) scale(.3)}to{opacity:0;transform:translate(var(--x),var(--y)) scale(1.5)}}
@media (prefers-reduced-motion:reduce){.frame{animation:none}.ptr{transition:opacity .2s}.ring.go{animation:none}}
</style><div class="frame"></div>
<div class="ring" id="ring"></div>
<div class="halo" id="halo"></div>
<div class="ptr" id="ptr"><svg width="62" height="72" viewBox="0 0 26 30"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a48bff"/><stop offset="1" stop-color="#5b3df5"/></linearGradient></defs><path d="M3 2 L3 23 L8.6 18.2 L12.4 27 L16.2 25.3 L12.4 16.8 L19.8 16.6 Z" fill="url(#g)" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg><b>Luna</b></div>
<script>
const ptr=document.getElementById("ptr"),ring=document.getElementById("ring");
const halo=document.getElementById("halo");
const put=(x,y)=>{halo.style.opacity=1;halo.style.transform="translate("+x+"px,"+y+"px)";ptr.style.opacity=1;ptr.style.transform="translate("+(x-7)+"px,"+(y-5)+"px)"};
window.__pointer=(x,y,kind,fx,fy)=>{
  if(kind==="drag"&&fx!==null){put(fx,fy);ptr.classList.add("down");setTimeout(()=>put(x,y),320);setTimeout(()=>ptr.classList.remove("down"),700);return}
  put(x,y);
  if(kind==="click"){setTimeout(()=>{ptr.classList.add("down");setTimeout(()=>ptr.classList.remove("down"),140);
    ring.style.setProperty("--x",x+"px");ring.style.setProperty("--y",y+"px");ring.classList.remove("go");void ring.offsetWidth;ring.classList.add("go")},280)}
};
</script>`;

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
export function createComputerOverlay(onStop: () => void): {
  show(): void;
  hide(): void;
  pointer(event: PointerEvent): void;
} {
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

  // Draws the agent's own cursor (the real one moves too, since it is the one that clicks).
  const pointer = (event: PointerEvent): void => {
    if (!border || border.isDestroyed()) return;
    const origin = screen.getPrimaryDisplay().bounds;
    const dip = (x: number, y: number): { x: number; y: number } => {
      const p = screen.screenToDipPoint({ x, y });
      return { x: p.x - origin.x, y: p.y - origin.y };
    };
    const to = dip(event.x, event.y);
    const from = event.fromX === undefined ? null : dip(event.fromX, event.fromY ?? 0);
    const args = [to.x, to.y, event.kind, from?.x ?? null, from?.y ?? null];
    const contents = border.webContents;
    const run = (): void => {
      void contents
        .executeJavaScript(
          `window.__pointer&&window.__pointer(${args.map((a) => JSON.stringify(a)).join(',')})`,
        )
        .catch(() => undefined);
    };
    // The first action can arrive while the overlay page is still loading.
    if (contents.isLoading()) contents.once('did-finish-load', run);
    else run();
  };

  return { show, hide, pointer };
}
