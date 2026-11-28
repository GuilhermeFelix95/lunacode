# Instructions for a coding agent that creates or explains Luna plugins

Read this when the user asks you to create, change, install or explain a Luna plugin. The full guide is `docs/plugins.md` in the Luna repository; the rules below are the ones that are easy to get wrong. Plugin API version: 1.

## What you may and may not do

- You write plugin files inside the plugin folder. That is all; no git is needed (Luna copies the folder).
- **Never install the plugin yourself.** Do not copy files into Luna's data folder and do not edit `plugins.json`. Installing is the user's trust decision, made in **Settings > Plugins**, where Luna shows the commit and a warning. Finish by telling the user the absolute folder path to paste there.
- Never put tokens, API keys or credentials in a plugin. Never read Luna's data folder.
- Plugin code runs as the user with no sandbox. Keep it minimal and say plainly what it does (files, network, processes). If the user asks you to install someone else's plugin, read its `plugin.json` and all its code first and summarise what it runs; do not recommend installing code you have not read.

## Procedure

1. Ask only what you cannot decide: what it should do and where to put the folder. Pick a lowercase `id` (`my-plugin`, letters, digits, `.` or `-`).
2. Pick the smallest contribution: colours or images only means a **theme with no `main`**; a live value means a status bar item; an action means a command.
3. Create the folder with `plugin.json` at its root (not in a subfolder). Required: `id`, `name`, `version`, `apiVersion: 1`, `minLunaVersion`. Use the Luna version shown in the status bar, or `0.0.0`.
4. Copy the closest example from `examples/plugins/` (`midnight-theme`, `hello-status`, `hello-panel`) and change it, instead of writing from memory.
5. Check against the limits below. Keep the folder small (up to 2000 files or 50 MB; `.git`, `node_modules` and symlinks are not copied).
6. Tell the user: open Settings > Plugins, paste `<absolute path>` (or press **Choose folder**), press Install, read the warning, confirm. For a later change: press **Update**.

## Limits that Luna enforces (invalid entries are silently dropped)

- Theme: tokens are `--name: value`; value up to 200 characters with none of `; { } < > \ @`, `url(`, `image-set`, `expression`, `/*`. Define both `dark` and `light`. At most 5 `.css` files (relative, no `..`). Images and fonts are referenced from the CSS with a relative `url()`; only `.css .png .jpg .jpeg .gif .webp .avif .svg .woff .woff2 .ttf .otf` are served. Overridable tokens are in `app/src/renderer/src/styles/tokens.css`.
- Status bar (`statusBar.set { id, text, tooltip?, clickable?, icon? }`): text 1 to 80 characters, tooltip up to 200, 8 items per plugin, `icon` one of `activity bell check clock cloud code cpu flame git-branch heart info list play rocket star terminal triangle-alert zap`. Send only after the `luna.init` message.
- Command (`contributes.commands`): `id` up to 64, `title` up to 60, optional `keybinding` exactly `Ctrl+Alt+<A-Z|0-9|F1-F12>` (optionally `Ctrl+Alt+Shift+…`). The plugin receives `command.run { id }`.
- Panel (`contributes.panels`: `{ id, title, html }`): `html` is a relative `.html` file plus optional `scripts` (up to 5 relative `.js` files, the only code served to the page; no network, no Luna access). It talks to the plugin with `parent.postMessage(data, '*')` and a `message` listener; the plugin gets `panel.message { panelId, data }` and replies with `panel.post { panelId, data }` (JSON, up to 64 KB). The page also receives `{ type: 'luna.theme', scheme, tokens }` (colour, radius and font tokens) on load and on theme changes; apply them with `document.documentElement.style.setProperty`. Copy `hello-panel`.
- Project: `luna.init` has `project: { folder, branch }` and `luna.project { folder, branch }` follows the active session (either may be `null`). Nothing else about the user's work is shared.
- Code talks JSON-RPC 2.0 through `process.parentPort` in Node. Keep state in the `dataDir` from `luna.init`, never in the plugin folder (it is replaced on update).

## When the user wants to learn

Build it with them in small steps: theme first (no code), then a status item, then a command. After each step have them press Update, and look at the result. Explain why each rule above exists (for example: Update copies the folder again, themes cannot load arbitrary URLs).
