# Writing Luna plugins

This guide takes you from an empty folder to an installed plugin. Everything here matches Luna's code (API version 1). The design reasoning lives in [design/05-plugins.md](design/05-plugins.md); this page is the hands-on version.

A plugin can add:

| You want to…                                          | Use                                    | Needs code (`main`)? |
| ----------------------------------------------------- | -------------------------------------- | -------------------- |
| Change colours, add a background image or a font      | a **theme** (`contributes.themes`)     | no                   |
| Show a live value in the status bar (with an icon)    | `statusBar.set`                        | yes                  |
| Add an action to the Ctrl+K palette, maybe a shortcut | a **command** (`contributes.commands`) | yes                  |
| Show your own page in a tab of the side panel         | a **panel** (`contributes.panels`)     | only to talk to Node |

A plugin is a folder (or Git repository) with a `plugin.json` at its root. Luna copies the folder, or clones the repository with your own `git`, shows a trust warning, and only then installs it.

## Categories

Add `categories` to `plugin.json` so Settings > Plugins can filter by it. Pick one or more from this fixed list:

| Category       | For                                      |
| -------------- | ---------------------------------------- |
| `theme`        | colours, backgrounds and fonts           |
| `productivity` | shortcuts, commands and workflow helpers |
| `git`          | branches, diffs and repository tools     |
| `editor`       | the file editor and explorer             |
| `agents`       | chat agents and sessions                 |
| `utilities`    | anything else that is useful             |

```json
"categories": ["theme"]
```

A theme should always list `theme`. Unknown names are ignored, and a plugin with no known category shows under **Other**.

## Before you start

- `git` in your PATH, only if you install from a repository (a plain folder needs no git).
- A Luna version number for `minLunaVersion`: the status bar shows it (for example `v0.0.0`). Use that value or lower.
- Code plugins run in Node as **you**, with your permissions. There is no sandbox, so never install or write a plugin you would not run in a terminal.

## 1. A theme, in five minutes

```text
my-theme/
  plugin.json
  theme.css
  grain.png
```

`plugin.json`:

```json
{
  "id": "my-theme",
  "name": "My theme",
  "version": "0.1.0",
  "apiVersion": 1,
  "minLunaVersion": "0.0.0",
  "description": "A warm dark theme.",
  "contributes": {
    "themes": [
      {
        "id": "warm",
        "label": "Warm",
        "css": ["theme.css"],
        "tokens": {
          "dark": {
            "--color-bg": "#16120f",
            "--color-surface": "#1e1915",
            "--color-primary": "#e0a458"
          },
          "light": {
            "--color-bg": "#faf5ee",
            "--color-surface": "#ffffff",
            "--color-primary": "#b9741a"
          }
        }
      }
    ]
  }
}
```

`theme.css` (optional; use it for what tokens cannot express):

```css
body {
  background-image: url('grain.png'); /* relative to this CSS file */
}
```

The tokens you can override are the ones in [`tokens.css`](../app/src/renderer/src/styles/tokens.css): colours (`--color-bg`, `--color-surface`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-primary`, `--color-accent`, `--color-danger`, `--color-success`, `--color-warn`, and their `-bg`/`-hover` variants), `--radius-*`, `--space-*`, `--font-sans`, `--font-mono`. Dark and light are separate blocks because Luna has both; define both, or a user on the other scheme sees the default colours.

Rules Luna enforces (a broken entry is **dropped**, the rest still works):

- Token name: `--` + lowercase letters, digits, dashes, up to 64 characters.
- Token value: up to 200 characters, plain CSS values only. These are rejected: `;` `{` `}` `<` `>` `\` `@`, `url(`, `image-set`, `expression`, `/*`. Images and fonts go in your CSS files instead.
- Up to 5 `.css` files per theme, relative paths, no `..`. Up to 20 themes per plugin. `label` up to 60 characters. Theme `id`: letters, digits, `.`, `_`, `-`.
- Luna serves only `.css`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`, `.svg`, `.woff`, `.woff2`, `.ttf`, `.otf` from your folder. `plugin.json`, your code and your data are never reachable from the UI.
- A theme CSS file can restyle the whole interface. That is why users get the trust warning.

### Keep the layout intact

A theme changes how Luna looks, never where things sit. Luna's components are tuned to exact sizes, so a theme that adds a border or padding anywhere shifts tabs, toggles and icons out of line.

- Colours, radius, fonts and spacing scales come from **tokens**. Use tokens first; they cannot break the layout.
- Use `theme.css` only for decoration: background images and gradients on `body`, selection colour, scrollbars, focus glow.
- Never set `padding`, `margin`, `width`, `height`, `gap`, `line-height`, `border-width`, `font-size` or `display` in `theme.css`.
- Never style bare element selectors (`button`, `input`, `code`, `pre`, `div`, `*`). They match every control, including ones that have no border today, and each extra pixel moves its neighbours. Luna's class names are generated and change between versions, so do not target them either.
- For a glow or an outline use `box-shadow` or `outline` (they take no space), never `border`.
- Body background goes on `body`; panels use `--color-surface` and `--color-bg`, so a pattern only shows where those tokens are translucent (for example `rgba(...)` values).
- Define dark and light tokens, then check both.

The user picks the theme in **Settings > Appearance**. A theme-only plugin starts no process.

## 2. A status bar item

Add `"main": "index.js"` to `plugin.json`. Luna runs that file in its own Node process and talks to it with JSON-RPC 2.0 over `process.parentPort`:

```js
/* global process */
let n = 0;
let id = 1;
const send = (method, params) =>
  process.parentPort.postMessage({ jsonrpc: '2.0', id: id++, method, params });

const show = () =>
  send('statusBar.set', { id: 'count', text: `Runs · ${n}`, icon: 'rocket', clickable: true });

process.parentPort.on('message', ({ data }) => {
  if (data.method === 'luna.init') show(); // data.params: { apiVersion, lunaVersion, dataDir, project }
  if (data.method === 'statusBar.click' && data.params.id === 'count') {
    n += 1;
    show();
  }
});
```

Limits: `text` 1 to 80 characters, `tooltip` up to 200, item `id` up to 64, **8 items per plugin**. `icon` must be one of: `activity`, `bell`, `check`, `clock`, `cloud`, `code`, `cpu`, `flame`, `git-branch`, `heart`, `info`, `list`, `play`, `rocket`, `star`, `terminal`, `triangle-alert`, `zap`. Calling `statusBar.set` again with the same `id` updates the item; `statusBar.remove` `{ id }` deletes it. A bad call gets a JSON-RPC error back (`-32602` invalid params, `-32601` unknown method, `-32600` not JSON-RPC); the plugin keeps running.

Wait for `luna.init` before sending. `dataDir` is a folder that survives updates; keep your plugin's state there (`fs.writeFileSync(path.join(dataDir, 'state.json'), …)`), never inside the plugin folder, which Luna replaces on update.

The complete example is [`examples/plugins/hello-status`](../examples/plugins/hello-status).

### Knowing the project

`luna.init` carries `project: { folder, branch }`: the folder and Git branch of the session the user is looking at (`null` when there is none, or no branch). When the user switches session or branch, Luna sends `{ method: 'luna.project', params: { folder, branch } }` (a notification) with the new values. That is all a plugin learns about the user's work: never prompts, CLI output or files.

```js
if (data.method === 'luna.project') show(data.params.branch ?? 'no branch');
```

## 3. A command and a shortcut

In `plugin.json`:

```json
"contributes": {
  "commands": [{ "id": "reset", "title": "Runs: reset counter", "keybinding": "Ctrl+Alt+R" }]
}
```

Luna sends your code `{ method: 'command.run', params: { id: 'reset' } }` (a notification, no reply needed):

```js
if (data.method === 'command.run' && data.params.id === 'reset') {
  n = 0;
  show();
}
```

- Commands show in the **Ctrl+K** palette only while the plugin is running (not when it is off or failed).
- `keybinding` is optional and must match `Ctrl+Alt+<A-Z | 0-9 | F1-F12>`, optionally `Ctrl+Alt+Shift+…`. Anything else is ignored, but the command still works from the palette. Ctrl+Alt is required so Luna's own shortcuts stay free. If two plugins claim the same keys, the first one wins.
- `id` up to 64 characters, `title` up to 60, up to 20 commands per plugin. Luna only forwards commands your manifest declares.

## 4. A side panel

In `plugin.json`:

```json
"contributes": { "panels": [{ "id": "main", "title": "Hello", "html": "panel.html", "scripts": ["panel.js"] }] }
```

`panel.html` is a normal page with `<script>` and `<style>`. Put your script files in the panel's `"scripts"` list (up to 5 `.js` files, relative paths) and load them with `<script src="panel.js"></script>`; inline `<script>` works too. Luna adds a tab named `title` next to Files, Changes and Git and shows the page in an isolated frame. The page cannot reach Luna, the network, cookies or storage, and only the `.js` files you list in `scripts` are served (`index.js` and other code stay unreachable). It may load your own CSS, images and fonts with relative URLs.

Page and plugin talk by messages (needs `main`):

```js
// in panel.html
parent.postMessage({ hello: true }, '*'); // to the plugin
window.addEventListener('message', (e) => show(e.data)); // from the plugin
```

```js
// in index.js, after luna.init
if (data.method === 'panel.message') {
  send('panel.post', { panelId: data.params.panelId, data: { count: ++n } });
}
```

Messages are JSON, up to 64 KB as text. `id` and `title` follow the same limits as commands (up to 20 panels). Luna also sends the page `{ type: 'luna.theme', scheme: 'light' | 'dark', tokens }` on load and each time the theme changes (including a plugin theme). `tokens` holds the current values of `--color-bg`, `--color-surface`, `--color-fill-1`, `--color-fill-2`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-divider`, `--color-primary`, `--color-on-primary`, `--color-accent`, `--color-danger`, `--color-success`, `--color-warn`, `--radius-sm`, `--radius-md`, `--font-sans` and `--font-mono`. Set them on `document.documentElement.style` and use `var(--color-text)` in your CSS. Until the first message arrives, use your own defaults. Complete example: [`examples/plugins/hello-panel`](../examples/plugins/hello-panel).

## 5. Try it on your machine

No git needed. Open **Settings > Plugins**, then either press **Choose folder** and pick your plugin folder, or paste its absolute path (for example `C:/Users/you/dev/my-theme`) into the address field. Press **Install**, read the warning, and confirm. The plugin appears in the list and switches on.

Luna **copies** the folder (without `.git`, `node_modules` or symbolic links; up to 2000 files or 50 MB), so the installed copy does not change when you edit your files. Edit loop: change your files, then press **Update** on the plugin and Luna copies the folder again. The "commit" shown is a short fingerprint of the copied files, so you can see whether it changed.

To see whether an installed plugin has a newer version, press **Check for updates** in Settings > Plugins. Luna asks the plugin's source (your own `git`, or re-reads the folder) only when you press it, marks the ones with news as **Update available**, and never updates by itself.

If the folder is a Git repository, Luna clones it instead, so only **committed** work is installed (commit before **Update**). To share a plugin, push it to GitHub; anyone installs it with `owner/repository`, optionally pinning a tag or commit in the **ref** field. Updates are always manual.

## 6. When it does not work

| What you see                                     | Cause and fix                                                                                                                                                        |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "no valid plugin.json, so nothing was installed" | The file is missing from the folder root, is not committed (for a Git repository), or a required field is wrong (see below).                                         |
| "already installed"                              | Same `id` as an installed plugin. Use **Update**, or uninstall first.                                                                                                |
| Stays off, "Requires Luna X or newer"            | Lower `minLunaVersion`, or update Luna.                                                                                                                              |
| "Git was not found in your PATH"                 | Install git and restart Luna.                                                                                                                                        |
| Status **Failed**                                | Your process exited (an uncaught error). Fix it, press **Update**, or switch it off and on.                                                                          |
| Theme missing in Appearance                      | The plugin is off, or the theme entry was dropped (check `id`, `label`, token names and values).                                                                     |
| Colour changes in one scheme only                | You defined `dark` but not `light` tokens (or the reverse).                                                                                                          |
| Panel tab missing or blank                       | The plugin is off, or the entry was dropped (`html` must be a relative `.html` file inside the folder). A page that does nothing: list its `.js` files in `scripts`. |
| Shortcut does nothing                            | Not `Ctrl+Alt+…` form, another plugin owns it, or the plugin is not running.                                                                                         |

`plugin.json` required fields: `id` (lowercase letters and digits separated by `.` or `-`, up to 64), `name`, `version` (`1`, `1.2` or `1.2.3`), `apiVersion` (an integer, currently `1`), `minLunaVersion`. Optional: `description`, `main` (relative path inside the folder), `contributes`.

## What plugins cannot do (yet)

- No JavaScript injected into the interface and no tabs in the editor area. A plugin reaches the UI through themes, status items, commands and its own isolated side panel pages.
- No access to prompts, CLI output, tokens or credentials. Luna never gives them to plugins.
- No API to read sessions or the project yet.
- Subfolders of a repository or folder are not supported: `plugin.json` must be at the root.

## Using a chat agent

You can ask the coding CLI running inside Luna to write or install a plugin for you. It cannot install it for you: **you** confirm in Settings > Plugins, because that step is the trust decision. Point the agent at [`examples/plugins/AGENTS.md`](../examples/plugins/AGENTS.md) (copy it into the chat, or into a project's own instructions file). Typical requests:

- "Make a Luna theme in `~/dev/ocean-theme` with a deep blue dark mode, then tell me what to paste in Settings > Plugins."
- "Add a status bar item to my plugin that shows the current time, and a command to hide it."
- "Explain what this plugin I found on GitHub does before I install it." The agent should read the repository's `plugin.json` and code and summarise what it runs; it should not install it.
- "Teach me how plugins work by building a counter with me, step by step."
