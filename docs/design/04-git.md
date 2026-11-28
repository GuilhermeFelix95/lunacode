# Screen 4 · Git

Approved 2026-11-28: **option A**, two tabs in the side panel. `Changes` lists the files that differ from `HEAD` and opens each diff as a tab beside the conversation; `Git` holds branches and worktrees. A folder without a repository offers `Start a repository` (`git init`).

Job: see the state of the repository, switch or create a branch, use worktrees and review the diff of what changed. Push and pull are out of v1.

## Structure

- **Side panel** (`features/explorer/SidePanel`): `Files | Changes | Git`, all three work.
- **Changes** (`features/git/ChangesPanel`): header with branch and count; rows with a status letter (`M` `A` `D` `U` `C`, also announced as text), the path and `+N −N`. Conflicts sort first. Capped at 500 rows. When the list changes while the tab is open (the CLI wrote files), a note says `Updated just now` with the count of new files and `Dismiss`; it is not shown on first load.
- **Git** (`features/git/GitPanel`): branches (the current one has a dot and the word `Current`), worktrees, inline forms for a new branch and a new worktree.
- **Diff tab** (`features/git/DiffPane`): read-only unified diff against `HEAD` using the shared `Diff` component. The tab path is `diff:<path>` (`unified-diff.ts`), shown as `name · diff`.
- **Shared states** (`features/git/GitStates`): loading, git missing, not a repository, read error.

## Data flow

`main/services/git.service.ts` runs the user's own `git` from PATH with `execFile` (no shell), `LC_ALL=C` and `GIT_TERMINAL_PROMPT=0`. No command used here touches the network or credentials. Channels: `git:status`, `git:branches`, `git:switch`, `git:create-branch`, `git:worktrees`, `git:worktree-add`, `git:worktree-remove`, `git:init`, `git:diff`. Branch names are validated with `git check-ref-format --branch` and may not start with `-`. The renderer polls every 3 s so changes made by the CLI appear without a reload.

## States implemented

| State                        | How                                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading                      | Skeleton rows.                                                                                                                                                |
| Folder without git           | Sentence plus `Start a repository`.                                                                                                                           |
| Git not on PATH              | Danger note, `Try again`; Luna never installs executables.                                                                                                    |
| Read error                   | Danger note with the reason, `Try again`.                                                                                                                     |
| Repo without commits         | `No commits yet`; the Git tab says branches appear after the first commit.                                                                                    |
| Clean                        | `No changes` and a `Go to Git` button.                                                                                                                        |
| With changes                 | Letter, path, `+N −N`; click opens the diff tab.                                                                                                              |
| Many changed files           | First 500 rows and a footer with the rest.                                                                                                                    |
| Long names                   | Ellipsis, full path in the tooltip.                                                                                                                           |
| Merge conflict               | `Merging` in the header, danger note, conflicted files first. Luna does not resolve conflicts.                                                                |
| Detached HEAD                | Short hash in the header and a warning.                                                                                                                       |
| No upstream                  | Plain words in the header, not an error.                                                                                                                      |
| Switch blocked by changes    | Warning note listing the files; the branch does not change; `Dismiss`.                                                                                        |
| Switching                    | Spinner and `Switching…` on the row; other rows disabled.                                                                                                     |
| Create branch                | Inline field, `Create` is the only primary; Enter creates, Esc cancels.                                                                                       |
| Invalid or existing name     | Danger border plus text under the field.                                                                                                                      |
| Worktrees                    | Path, branch and changed count; `Open session` (same CLI as the active session, default permission mode) and `Remove` on every one except the current folder. |
| Remove worktree with changes | Warning with `Keep` (default focus) and `Remove anyway`; no primary, either can lose work.                                                                    |
| Diff empty / binary / large  | A sentence; diffs over 2000 lines offer `Open anyway`.                                                                                                        |
| Changed by the CLI           | The 3 s refresh updates the list and the open diff silently.                                                                                                  |

## Deviations from the approved states, and why

- **Worktree rows cannot be opened as a session** yet; they can only be removed.
- **Branch dates** use `Intl.RelativeTimeFormat`, so they follow the UI language.
- **Paths are relative to the repository root.** If the session folder is a subfolder of the repository, a changed file may not open from the tree and the diff tab uses the repository path.
- **Not verified in the real app:** merge conflict, detached HEAD, the blocked-switch note and worktree add/remove. The blocked switch and the worktree flows are covered by service tests against real git.

## Open

- Start a session inside a worktree.
- Sessions in a subfolder of a repository (paths relative to the session folder).
