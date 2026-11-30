# Luna

[Leia em português](README.pt-BR.md)

**Open-source Agentic Development Environment (ADE)** that runs the coding CLIs already installed on your machine.

Luna is a native desktop GUI orchestrator — **not** a CLI replacement and **not** an AI provider. It detects the coding agents on your `PATH`, reuses their native logins and session history, and gives you a unified workspace with parallel sessions, multi-agent orchestration, diffs, file explorer, Monaco editor, Git, and an integrated terminal.

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Releases](https://img.shields.io/github/v/release/GuilhermeFelix95/lunacode)](https://github.com/GuilhermeFelix95/lunacode/releases)

---

![Luna Workspace and Orchestrator](docs/screenshots/workspace.png)

## Features

- **Multi-CLI Parallel Sessions** — Run Claude Code, Codex, Antigravity, and OpenCode side-by-side in tabs across multiple workspaces.
- **Multi-Agent Orchestrator** — Delegate specialized roles across different CLIs and watch live handoffs in the Orchestrator panel.
- **Native Permission & Diff Control** — Mirrors each CLI's exact permission/approval modes (never invents or silently enables modes) with inline diffs.
- **Built-in Workspace Tools** — File explorer, Monaco code editor, Git changes/branches/worktrees, embedded terminal (`node-pty` + `xterm.js`), built-in browser panel, and inline visuals.
- **Themes & Plugins** — System / Light / Dark modes, built-in **GTA VI** theme preset, and an extensible plugin system.
- **Zero Telemetry & Zero Credential Storage** — Luna never reads, stores, copies, or forwards your API keys or tokens. Authentication stays inside each CLI.

## Supported CLIs

Luna automatically detects installed agents from your `PATH`:

| CLI             | Integration               | Credentials & History           |
| --------------- | ------------------------- | ------------------------------- |
| **Claude Code** | Structured stream adapter | Managed natively by Claude Code |
| **Codex**       | Structured adapter        | Managed natively by Codex       |
| **Antigravity** | Structured adapter        | Managed natively by Antigravity |
| **OpenCode**    | Structured adapter        | Managed natively by OpenCode    |

![Detected Agents](docs/screenshots/agents.png)

## Themes & Appearance

Switch between **System**, **Light**, and **Dark** modes at any time — both the default **Luna** theme and the built-in **GTA VI** preset adapt automatically.

![Appearance Settings](docs/screenshots/appearance.png)

## Downloads

Prebuilt installers are published on [GitHub Releases](https://github.com/GuilhermeFelix95/lunacode/releases):

- **Windows:** `.exe` (NSIS installer with automatic updates)
- **macOS:** `.dmg` / `.zip`
- **Linux:** `.AppImage` / `.deb`

## Architecture

Luna is an Electron + TypeScript `pnpm` monorepo:

- `app/` — Electron main process (`services/`, `ipc/handlers/`, `security/`, `window/`), preload bridge, and React + Vite renderer (`features/`, `components/`).
- `adapters/<cli>/` — Isolated adapter packages implementing a shared interface (adding a CLI requires only an adapter, with no CLI special-casing in `app`).
- `shared/` — Shared TypeScript types and typed IPC channel contracts.

### Security Model

- Renderer runs with `contextIsolation: true`, `sandbox: true`, and `nodeIntegration: false`.
- All filesystem, Git, terminal, and process access flows through typed IPC handlers in the main process.
- Telemetry is off; Luna makes no network calls of its own (other than explicit user-triggered update checks against GitHub Releases).

## Development

Requirements: **Node.js >= 20** and **pnpm**.

```bash
pnpm install
pnpm --filter @luna/app dev
```

### Verification

```bash
pnpm format:check
pnpm lint
pnpm --filter @luna/app typecheck
pnpm test
pnpm --filter @luna/app build
```

## License

Apache-2.0 — see [NOTICE](NOTICE) for third-party attributions.
