# 05 · Plugins (spec, not built)

Status: decided on 2026-11-28 with the maintainer. Nothing here is implemented yet.

Luna is open source, so anyone can customise it. A plugin adds themes, backgrounds, status bar items and commands. Installing one affects only the user who installed it.

## Model

- **A plugin is a Git repository** with a `plugin.json` at its root (or in a subfolder, `owner/repo/subdir`).
- **Installed per user**, in `<Luna data folder>/plugins`, never inside a project. Opening a project never installs or runs a plugin.
- **Install by URL** (`owner/repo` or a full Git URL). Luna runs the user's own `git` from the PATH to clone. Luna makes no network calls of its own and handles no credentials.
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
| `contributes`    | no       | `themes`, `statusBarItems`, `commands` (see below).    |

## What a plugin can contribute (v1)

- **Themes and backgrounds, declarative.** CSS files, token overrides and images. Luna applies them to the renderer. Tokens follow [foundations.md](foundations.md).
- **Status bar items** (right side): text, icon, optional click action.
- **Commands** for the command palette: id, title, handler in the plugin's code.

Side panels and workspace tabs stay reserved in the layout and are not part of v1.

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

- A field to paste a repository URL, with `Install` and an optional ref.
- The trust warning above, shown before the first clone is kept.
- The installed list: name, version, commit, state (`Enabled`, `Disabled`, `Failed`, `Needs a newer Luna`), with `Enable`, `Disable`, `Update` and `Uninstall`.
- States to design before building: empty list, installing, `git` missing from the PATH, clone failed, manifest invalid, API too new, plugin crashed, update available is **not** checked automatically.

## Open

- The exact message protocol and the published API package name.
- Where Settings opens from (no Settings screen exists yet).
- A theme-only plugin with no code could skip the Node process entirely.

## Sources

- Herdr plugins: <https://herdr.dev/docs/plugins/>
- Electron `utilityProcess`: <https://www.electronjs.org/docs/latest/api/utility-process>
