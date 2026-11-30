# Luna – Project Rules

Luna is an open source (Apache-2.0) ADE (Agentic Development Environment): a GUI that runs the coding CLIs the user already has installed. It is not a CLI replacement and not an AI provider.

## Product rules

- Supported CLIs in v1: Claude Code, Codex, OpenCode, Antigravity.
- Detect CLIs only through the user's PATH. Never ask for or install executables.
- Luna NEVER stores, reads, copies or forwards credentials, tokens or API keys. Login is done by each CLI; Luna only shows whether a CLI is available/logged in.
- Prefer each CLI's structured/headless mode (JSON stream, ACP, etc.). Fall back to an embedded PTY only when none exists.
- Reuse each CLI's native session history. Luna stores only its own local preferences.
- Mirror each CLI's permission/approval modes (including auto/no-prompt modes) exactly as the CLI offers them. Never invent or silently enable a mode.
- v1 scope: sessions/chat (parallel), permission approvals and diffs, file explorer + editor, git (branches, worktrees, diff). Windows first; macOS/Linux later.

## Stack and structure

- Electron + TypeScript, pnpm monorepo: `app` (Electron main/renderer), `adapters/<cli>` (one isolated adapter per CLI, same interface), `shared`.
- Terminal: node-pty + xterm.js. Editor: Monaco.
- `app/src/main`: `bootstrap.ts` is the composition root; `services/` hold logic (no Electron imports, testable), `ipc/handlers/` are thin and one file per feature, `security/` and `window/` isolate hardening and window creation.
- `app/src/renderer/src`: `features/<name>/` (UI + hooks + store per feature), `components/` (shared UI, one folder per component with its CSS Module), `ipc/luna.ts` is the only access to `window.luna`.
- New IPC channel = add it to `shared/src/ipc` (`channels.ts`, `contract.ts`), a handler in `main/ipc/handlers`, and the call in `preload`.
- Adding a CLI = adding an adapter; do not special-case CLIs in `app`.

## Security

- Renderer: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
- All process/file access goes through typed IPC handled in the main process.
- Computer use (built-in plugin, Windows) is on by default with a first-run notice and an always-visible border, Stop button and Ctrl+Alt+Esc; users pick its safety level in Plugins. This is Luna's own feature, not a CLI permission mode.
- Telemetry off. Luna checks GitHub Releases only when the user explicitly requests an update check; CLI sessions and Git-based plugin operations use their own network paths.
- Never log prompts, outputs or tokens; log technical events only.

## Quality

- TypeScript `strict`, ESLint, Prettier.
- Vitest unit tests required for adapter logic.
- GitHub Actions CI runs lint, typecheck and tests on every PR.

## Language and workflow

- Code, comments, commits and docs in English. UI uses i18n with pt-BR and en.
- One branch per change (`feat/…`, `fix/…`, `docs/…`); small, focused commits; push/PR/merge only when the maintainer asks.
- Make surgical changes; do not refactor unrelated code.
