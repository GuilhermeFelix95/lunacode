# Screen 3 · File explorer and editor

Approved 2026-11-28: **option A**, files open as tabs next to the conversation and the file tree lives in a side panel.

Job: find a file in the session folder, read it, edit it and save it. One next action per state; nothing saves by itself.

## Structure

- **Workspace area** (`features/workspace/WorkspaceArea`): a tab strip (the conversation first, then one tab per open file) and the active tab's content. The strip only appears once a file is open. The conversation stays mounted while a file is shown, so its scroll position is kept.
- **Side panel** (`features/explorer/SidePanel`): 300px, right of the workspace. A `Files | Changes | Git` control; all three work since screen 4.
- **File tree** (`features/explorer/FileTree`): lazy, one query per folder, refreshed every 4 s so files written by the CLI appear without a reload. Folders first. Dependency and build folders (`node_modules`, `dist`, `build`, `out`, `.git`, `.next`, `coverage`) are muted.
- **Editor** (`features/editor/EditorPane`): Monaco, themed from the design tokens (`monaco-setup.ts`). A breadcrumb row shows the path and the state (`Unsaved · Ctrl S`, `Saving…`, `Read only`, `Deleted on disk`).
- **Tabs**: file name, a dot when there are unsaved changes (also announced as text), a spinner while saving, a close button.

## Data flow

All file access goes through typed IPC (`fs:list`, `fs:read`, `fs:write`, `fs:stat`) handled by `main/services/file.service.ts`. Every path is relative to the session folder and `resolve()` rejects anything that leaves it. The renderer never touches the disk. State of open files lives in `features/workspace/workspace.store.ts`; the rules (dirty, disk change, next tab) are pure functions in `workspace.logic.ts` with unit tests.

## States implemented

| State                           | How                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------ |
| Tree loading                    | Skeleton rows.                                                                                   |
| Tree empty                      | `This folder is empty` and what to expect.                                                       |
| Tree read error                 | Danger note on that folder only, `Try again`; the rest of the tree keeps working.                |
| Very large folder               | Only the first 2000 entries are drawn; a footer says how many were left out.                     |
| Long names                      | Ellipsis at the end, full path in the tooltip; the editor breadcrumb shows the whole path.       |
| Git-ignored (approximation)     | Known dependency and build folders are muted.                                                    |
| No file open                    | No tab strip; the conversation fills the area.                                                   |
| File loading                    | Tab opens at once; skeleton lines until the read ends.                                           |
| Edited, saving, saved           | Dot on the tab and `Unsaved · Ctrl S`; spinner and `Saving…`; Monaco is read-only while saving.  |
| Save failed                     | Danger note with the reason and `Try again`; the text is kept.                                   |
| Changed on disk, edits of yours | Warning note with `Keep mine` and `Load theirs`; no primary button, either choice can lose work. |
| Changed on disk, no edits       | Reloads silently and shows `Updated from disk just now` with `Dismiss`.                          |
| Deleted on disk                 | Warning note; the text stays; `Save to recreate`.                                                |
| Read only                       | Locked editor and a plain note.                                                                  |
| Binary / too large              | No editor; a sentence and the size. Files above 5 MB offer `Open anyway` (hard limit 50 MB).     |
| Close with unsaved changes      | Inline dialog over the area: `Save` (default focus), `Don't save`, `Cancel`; Esc cancels.        |

## Deviations from the approved states, and why

- **Git markers in the tree.** Files show `M`/`A`/`U`/`C` and folders a dot, from the same status query as the Changes tab. Paths are relative to the session folder, so a session in a subfolder of a repository works the same way.
- **"Git-ignored" is a fixed name list**, not `.gitignore`. Real ignore rules arrive with git.
- **No `Compare` button** in the "changed on disk" note; it needs a diff editor and is left for later.
- **No virtualization or filter** in very large folders; the list is capped at 2000 rows instead.
- **Many tabs** scroll sideways; there is no "show all" menu yet.
- **Tree load skeleton** shows immediately, not after 200 ms.
- **`Ctrl P` search and a saved-as flow** are not built (`Save as…` in the save-failed note was dropped).
- **The editor is lazy-loaded.** `EditorPane` (Monaco) is a separate chunk of about 5.2 MB that loads when the first file opens; the main renderer chunk went from about 6.2 MB to about 0.9 MB. Languages are still bundled (basic tokenizers, no language services).

## Open

- Close a session's tabs when the session closes (`workspace.store.forget` exists but is not called yet).
- Load Monaco languages on demand.
