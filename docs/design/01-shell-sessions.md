# Screen 1 · Shell and parallel sessions

Approved 2026-11-28: **option A**, sidebar plus one conversation, with the side panel opening on demand.

Job: run several agent sessions in parallel, see at a glance which needs attention, and approve or deny without leaving the conversation.

## Structure

```
┌ title bar (36) ───────────────────────────────────┐
│ sidebar (264)   │ header (40): title · CLI · project · actions │
│  project A · n  │ conversation (single column, max 720)        │
│   ● session     │   user message · assistant text              │
│   ● session     │   tool call rows (one line each)             │
│  project B · n  │   approval card (inline)                     │
│   ● session     │ composer                                     │
│  + New session  │                                              │
├ status bar (24): CLI · branch · mode ─ sessions · needs you ───┤
```

- **Sidebar:** sessions grouped by project; each row shows its state dot and, when relevant, the state word. The group header shows the number of sessions. "New session" sits at the bottom with its shortcut (`Ctrl N`).
- **Header:** session title, CLI and project in muted text, and on the right the actions: split the workspace and toggle the side panel.
- **Conversation:** one centred column (max 720px). Tool calls collapse to one line; approvals appear inline, below the last tool call, never in a modal.
- **Composer:** one bordered box; permission mode in the bottom bar exactly as the CLI offers it.
- **Status bar:** active CLI, branch, permission mode, and on the right the session count and how many need the user. Plugin items appear on the right.
- **Side panel:** hidden by default. It opens at the right (360px) for changes, files and git, which are screens 2 to 4.

## Behaviour

- On first use, guide the user through a short introduction, detecting their existing CLIs, and choosing a project folder. Login remains in the CLI.
- A new conversation inherits the active project's folder. Its header allows choosing an available CLI and another folder before the first message; the CLI stays fixed after sending.
- On launch, restore open sessions and the active selection from local layout metadata and each CLI's native history. Do not resend messages. Show interrupted turns and retain unavailable sessions with retry and project-folder recovery.
- A draft conversation retains its CLI and project choices after restart; unsent text is not stored.
- Switching sessions is a click on a sidebar row or the keyboard (`Ctrl 1…9`, `Ctrl Tab`); every action is also reachable by mouse.
- A session that needs the user shows `warn` in the sidebar and in the status bar count, even when it is not the active one.
- The sidebar collapses to hide names; dots stay visible so state is never lost.
- Empty state (no sessions): the workspace shows the detected CLIs and a "New session" action.

## Extension points reserved here

Sidebar panel, workspace tab (side panel tabs), command palette entry, theme, status bar item. The plugin API is a separate design.

## Not decided in this screen

- Split panels (several conversations side by side): option B in the review, deferred, not rejected. Revisit when the workspace gets splittable panels.
- The attention bar (option C) is not part of v1.
