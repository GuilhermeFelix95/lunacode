# DESIGN.md · Luna

> If this file and the code disagree, the code wins until the maintainer decides. Note the conflict under Open questions.

## Product

Luna is an open source (Apache-2.0) ADE (Agentic Development Environment): a desktop GUI that runs the coding CLIs the user already has installed (Claude Code, Codex, OpenCode, Antigravity). It is not a CLI replacement and not an AI provider. Windows first; macOS and Linux later.

Main job of the most-used screen: run several agent sessions in parallel, see at a glance which one needs attention, and approve or deny what an agent wants to do without leaving the conversation.

v1 screens, in approval order: shell with parallel sessions, diffs and edit approvals, file explorer and editor, git (branches, worktrees, diff).

## Audience and voice

Developers who already use agent CLIs (assumed). UI language is pt-BR and en through i18n. Voice: short, plain, no marketing words, no emoji in the interface (assumed). Dates and times follow the OS locale.

## Mood

Words: precise, elegant. Quiet by default: the interface steps back and the agent's work is the focus.
Never like: a crowded IDE panel, a generic SaaS dashboard, neon / gamer / hacker, a childish chatbot.

## Brand

- Name: Luna.
- Logo: none yet. A simple monogram is proposed during foundations (assumed).
- Palette: to be proposed anew by `craft-system`; the skeleton's purple `#6d4aff` is a placeholder, not a brand decision.
- Fonts: sans for prose, mono only for code and commands (pair to be proposed; Segoe UI in the skeleton is a placeholder).
- Themes: dark by default, plus light and system. Themes, including future plugin themes, only swap CSS tokens.

## References

- Claude Code and Codex (agent interfaces) — take: single-column linear conversation; tool calls collapsed to one line that expands; monospace for code and commands; inline approval in the flow. Avoid: everything in mono including prose; weak visual hierarchy.
- Herdr — take: per-session state always visible (working / blocked / idle); minimal chrome; fast keyboard navigation; plugin extensibility. Avoid: keyboard-only dependence (every action must be discoverable by mouse); terminal aesthetics (character grids, text dividers).

## Constraints

- Desktop, Windows first; minimum window width about 960 px.
- WCAG AA contrast; visible focus; everything operable by keyboard and mouse.
- One outline icon set (Lucide, assumed).
- Minimal motion: short transitions only; respect `prefers-reduced-motion`.
- Layout: sidebar of sessions grouped by project, each with its state; workspace with splittable panels.
- Plugins: only extension points are reserved in the layout (sidebar panel, workspace tab, command palette entry, theme, status bar item). The plugin API is specified in [docs/design/05-plugins.md](docs/design/05-plugins.md).
- Colours, spacing and type come only from CSS tokens in `app/src/renderer/src/styles/tokens.css`; components use CSS Modules.

## Decisions log

- 2026-11-28 — First use explains Luna, detects available CLIs and asks for a project folder. New conversations inherit the active project and allow changing CLI or folder until the first message; afterwards the CLI stays fixed.
- 2026-11-28 — Restore open conversations and the active selection on launch using CLI-native history. Start each existing CLI session without resending prompts; show interruptions and recoverable errors. Store only layout metadata, never unsent message text.
- 2026-11-28 — `DESIGN.md` at the root plus one page per screen in `docs/design/` (English) — contributors need the approved contract in the repo, not only in artifacts.
- 2026-11-28 — Artifacts are used to approve each screen (2–3 options when in doubt); only approved designs are recorded in the repo — keeps the docs free of discarded ideas.
- 2026-11-28 — Plugins reserve extension points only — avoids redoing the layout later without designing the plugin API now.
- 2026-11-28 — Dark default with light and system; tokens swappable — keeps the existing theme selector and allows plugin themes.
- 2026-11-28 — New palette to be proposed instead of keeping the placeholder purple — maintainer's choice.
- 2026-11-28 — Foundations approved: neutral palette with one cool blue accent, primary action in the text colour, Geist + Geist Mono, 4px spacing — see [docs/design/foundations.md](docs/design/foundations.md).
- 2026-11-28 — First component wave approved (button, field, state dot, session row, tool row, approval card, composer, tab, menu) — see [docs/design/components.md](docs/design/components.md).
- 2026-11-28 — Screen 1 approved as option A (sidebar plus a single conversation; side panel on demand); split sessions deferred — see [docs/design/01-shell-sessions.md](docs/design/01-shell-sessions.md).
- 2026-11-28 — Screen 2 approved as option A (diff inside the approval card, first-hunk preview, expands to a unified diff); built from tool input only, deviations listed — see [docs/design/02-diff-approval.md](docs/design/02-diff-approval.md).
- 2026-11-28 — Screen 3 approved as option A (editor as a tab beside the conversation, file tree in a 300px side panel with Files | Changes | Git); built with file IPC and Monaco, deviations listed — see [docs/design/03-explorer-editor.md](docs/design/03-explorer-editor.md).
- 2026-11-28 — Screen 4 approved as option A (Changes and Git tabs; the diff opens as a tab; a folder without git offers git init); built on the user's own git with no network or credentials — see [docs/design/04-git.md](docs/design/04-git.md).
- 2026-11-28 — Superseded by the conversation setup decision above: new sessions previously started in Luna's own empty folder (`Documents/Luna Workspace`); "Open project…" picked another folder.
- 2026-11-28 — Plugin API specified: Git repo installed per user by URL through the user's `git`, `plugin.json`, Node code in an isolated process with full user power and a trust warning, visual customisation through CSS/tokens/contributions only (no JS injected into the renderer), manual updates — see [docs/design/05-plugins.md](docs/design/05-plugins.md).
- 2026-11-28 — Screen 5 approved as option A (Settings as a tab beside the conversation; install field on top; one row per plugin with switch, update and uninstall; trust step before the clone is kept; no automatic update checks) — see [docs/design/05-plugins.md](docs/design/05-plugins.md).
- 2026-11-29 — Replaced the native `<select>` theme picker in the status bar and Settings with a custom trigger + `Menu` popover (`ThemeToggle`) and added built-in `GTA VI Light` (`gta-vi-light`) and `GTA VI Night` (`gta-vi-dark`) themes always listed in the picker.
- 2026-11-29 — Aligned `OrchestratorModal` to Luna's foundations contract (`radius-md` controls/fields, `fill-1` inputs, weight `500` headings, `tint-selected` active state, aligned grid columns, dialog `fade`/`pop` motion) and added local saved Orchestrator profiles so users can switch and test multi-agent setups with one click.

## Open questions

- Audience and voice were inferred (developers; plain voice; no emoji) and not confirmed (assumed).
- Logo: the crescent monogram shown in the foundations review is a proposal and not yet formally approved.
- The approved tokens are not yet applied to `app/src/renderer/src/styles/tokens.css`.
- Is Lucide the icon set? (assumed)
- Minimum window size of 960 px is assumed.
