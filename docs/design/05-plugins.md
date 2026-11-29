# 05 · Plugins

Status: spec and Screen 5 design approved on 2026-11-28 with the maintainer. Implemented: install, update, uninstall, the Plugins screen, the runtime, status bar items and icons, themes, commands and shortcuts.

Luna is open source, so anyone can customise it. A plugin adds themes, backgrounds, status bar items and commands. Installing one affects only the user who installed it.

## Model

- **A plugin is a folder or Git repository** with a `plugin.json` at its root. Hands-on guide: [../plugins.md](../plugins.md).
- **Installed per user**, in `<Luna data folder>/plugins`, never inside a project. Opening a project never installs or runs a plugin.
- **Install by URL or from a folder.** A URL (`owner/repo` or a full Git URL) is cloned with the user's own `git` from the PATH. A local folder (typed path or the native folder picker) without a `.git` is **copied** (no `.git`, `node_modules` or symlinks; up to 2000 files or 50 MB), and Update copies it again. A local folder that is a Git repository is cloned as before. The trust step is the same. Luna does not read or store Git credentials. Separately, its updater contacts GitHub Releases only after the user requests an update check.
- **Pin a revision** with a tag or commit (`ref`). **Updating is manual**; nothing changes on the user's machine until they ask.
- **Enable, disable and uninstall** at any time. Uninstalling keeps the plugin's config and state folders (like Herdr), with an option to delete them.

## Manifest (`plugin.json`)

| Field            | Required | Notes                                                  |
| ---------------- | -------- | ------------------------------------------------------ |
| `id`             | yes      | Unique, lowercase, dot or dash separated.              |
| `name`           | yes      | Shown in the Plugins screen.                           |
| `version`        | yes      | The plugin's own version.                              |
| `apiVersion`     | yes      | Luna refuses a plugin whose API is newer than its own. |
| `minLunaVersion` | yes      | Luna refuses to enable it on an older app.             |
| `description`    | no       |                                                        |
| `main`           | no       | Node entry file; omit for a plugin of CSS and assets.  |
| `contributes`    | no       | `themes`, `commands`, `panels` (see below).            |

## What a plugin can contribute (v1)

- **Themes and backgrounds, declarative.** CSS files, token overrides and images. Luna applies them to the renderer. Tokens follow [foundations.md](foundations.md).
- **Status bar items** (right side): text, icon, optional click action.
- **Commands** for the command palette: id, title, handler in the plugin's code.

- **Side panel tabs.** A plugin ships an HTML page; Luna shows it as a tab next to Files, Changes and Git, in an isolated frame (see below). Workspace tabs are not part of v1.

## How plugin code runs

- Code runs in a **separate Node process** (Electron `utilityProcess`), not in the renderer or the main process. It talks to Luna through a typed message API published as a package for plugin authors.
- It **can do anything the user can do** on the machine, like a Herdr plugin. There is **no permission model** in v1; trust is the user's decision.
- The renderer stays sandboxed (`contextIsolation`, `sandbox`, no `nodeIntegration`). Plugins **do not inject JavaScript into the renderer**; they reach the UI only through the contributions above.

## What the API can read

- Sessions: list, CLI, state (working, needs you, failed) and permission mode.
- Project: folder and current branch.
- Events: session started or ended, permission requested.
- **Never** prompts, outputs, tokens or credentials. Luna does not expose them to plugins, and it does not log them.

## Security note

Luna itself never reads, stores or forwards credentials. That guarantee covers Luna, **not third-party code the user installs**: a plugin runs as the user and can read what the user can read. So:

- Before installing, Luna shows the repository, the exact commit and a plain warning that the code runs as the user, and asks for confirmation.
- A project can never trigger an install.
- A crashing plugin cannot take Luna down (separate process); it is shown as failed in the Plugins screen.

## Screen 5: Plugins (inside Settings)

Approved as **option A**: Settings opens as a tab beside the conversation, and Plugins is a list with the install field on top. Mockups: [options](mockups/05-plugins-options.html), [states](mockups/05-plugins-states.html).

- **Install field** on top: repository URL (`owner/repo` or a Git URL), optional ref, `Install`. A hint says plugins run as the user.
- **One row per plugin**: name, repository, version, short commit, state pill, an on/off switch (applies at once, no restart), `Update` and `Uninstall`.
- **Trust step** before the clone is kept: repository, exact commit, version and API, and the warning that the code runs with the user's permissions.
- **Uninstall** asks for confirmation, with a checkbox "Also delete its config and saved data".
- **Plugin updates are never checked automatically**; repository installs and updates use the user's Git only after the user requests them. Luna's separate app updater checks GitHub Releases only after an explicit request in Settings.

### States

- List: empty, loading, plugins folder unreadable, many plugins with long names (the list scrolls, the install field stays on top).
- Installing: cloning (cancelable), trust step.
- Install errors: `git` not in the PATH, clone failed, invalid manifest, API too new, already installed.
- Plugin: enabled, disabled, needs a newer Luna (stays off), failed (short reason; Luna and other plugins keep running), updating, update failed (installed version unchanged), uninstall confirmation, switch on and off.

## Message protocol (API version 1)

JSON-RPC 2.0 objects sent with `postMessage`; the plugin uses `process.parentPort`. Types and limits live in `shared/src/plugin-protocol.ts`. A working example is in `examples/plugins/hello-status`.

| Direction      | Message                                                 | Notes                                                                      |
| -------------- | ------------------------------------------------------- | -------------------------------------------------------------------------- |
| Luna to plugin | `luna.init` (notification)                              | `apiVersion`, `lunaVersion`, `dataDir`; sent once at start.                |
| Plugin to Luna | `statusBar.set` {id, text, tooltip?, clickable?, icon?} | Text up to 80 chars, up to 8 items per plugin. Answers `null` or an error. |
| Plugin to Luna | `statusBar.remove` {id}                                 |                                                                            |
| Luna to plugin | `statusBar.click` {id} (notification)                   | Only for items with `clickable: true`.                                     |
| Luna to plugin | `command.run` {id} (notification)                       | Only for commands the manifest declares, and only while the plugin runs.   |

| Luna to plugin | `panel.message` {panelId, data} (notification) | A panel sent a message. Only for panels the manifest declares. |
| Plugin to Luna | `panel.post` {panelId, data} | Delivers `data` to the panel. JSON, up to 64 KB as text. |

Errors use `-32600` (invalid request), `-32601` (unknown method) and `-32602` (invalid params). A plugin whose process ends without Luna stopping it is shown as failed; turning it off and on starts it again.

## Themes and commands (manifest `contributes`)

```json
{
  "contributes": {
    "themes": [
      {
        "id": "midnight",
        "label": "Midnight",
        "css": ["theme.css"],
        "tokens": { "dark": { "--color-bg": "#0b1020" }, "light": { "--color-bg": "#eef2ff" } }
      }
    ],
    "commands": [{ "id": "reset", "title": "Hello: reset counter" }]
  }
}
```

- **Themes** are picked in Settings > Appearance; the choice is stored locally. Token names must look like `--color-bg`; values are plain CSS values (no `url(`, `;`, braces or comments). Up to 5 `.css` files per theme. Images and fonts are referenced with a relative `url()` inside those CSS files. A theme without code needs no Node process.
- **Commands** appear in the Ctrl+K palette while the plugin runs. Choosing one sends `command.run` to the plugin. An optional `keybinding` (`Ctrl+Alt+R`, `Ctrl+Alt+Shift+7`, `Ctrl+Alt+F5`) runs it from anywhere; Ctrl+Alt is required so Luna's own keys stay free, and an invalid key is ignored. If two plugins claim a key, the first wins.
- **Status bar icons:** `icon` in `statusBar.set` must be one of the names in `STATUS_ICONS` (`shared/src/plugin-protocol.ts`, lucide names such as `rocket`); anything else is an invalid-params error. Plugins cannot load their own images there.
- Invalid entries are dropped, not fatal. At most 20 themes and 20 commands per plugin; labels up to 60 characters.
- **Serving files:** the renderer loads plugin files through `luna-plugin://<plugin-id>/<path>`, handled by the main process. Only enabled plugins, only `.css`, images and fonts (and the declared panel pages and scripts), and only inside the plugin folder (`..` and symlinks that leave it are refused). Plugin code, `plugin.json` and data are never served, and the renderer cannot `fetch` these URLs.
- **Panels** (`contributes.panels`: `{ id, title, html }`): `html` is a relative `.html` file. Luna adds one tab per panel to the side panel and loads the page in an `<iframe sandbox="allow-scripts">` (no `allow-same-origin`), so the page has an opaque origin and cannot touch `window.luna`, the app DOM, cookies or storage. The page is served with a policy that allows only inline script and style plus the plugin's own CSS, images and fonts, with no network, forms or nested frames. Only the declared HTML file is served as a page, and only the `.js` files in the panel's `scripts` list (up to 5) are served as code, under the same policy; inline scripts also work. Other `.js` files, including `main`, are never served. The page talks to its plugin with `parent.postMessage(data, '*')`; Luna relays it as `panel.message`, and the plugin answers with `panel.post`, which Luna delivers to the page's `message` event. Luna accepts messages only from that frame and only for declared panels. Luna also posts `{ type: 'luna.theme', scheme, tokens }` to the page on load and on every theme change, so it can match the app (token list in `PluginPanelFrame.tsx`). The tab shows for every active plugin, but messages flow only while the plugin runs.
- A theme CSS file can restyle the whole interface. This is covered by the trust warning: install only plugins you trust.

## Open

- The published API package name (for now the types are in `@luna/shared`).
- The palette lists only plugin commands.

## Sources

- Herdr plugins: <https://herdr.dev/docs/plugins/>
- Electron `utilityProcess`: <https://www.electronjs.org/docs/latest/api/utility-process>
