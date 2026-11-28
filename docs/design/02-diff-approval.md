# Screen 2 · Diffs and edit approval

Approved 2026-11-28: **option A**, the approval card shows a compact preview of the first hunk and expands to the full unified diff.

Job: review the edit (`Edit`, `MultiEdit`, `Write`) that a CLI proposes, then allow or deny it. One next action: **Allow** or **Deny**.

## Structure

- **Card** (`features/session/ApprovalCard`): title (`Allow Edit?`), a file block, the button row. The diff lives inside the card, never in a modal.
- **File block:** file icon, path (ellipsis on the left so the file name stays visible), `+N −M` counts, the diff, and a bar `N hunks · showing the first` with a `Show full diff` link.
- **Preview:** first hunk, at most 9 lines. **Full diff:** every hunk, scrolls inside the card (max 230px), buttons stay visible.
- **Diff** (`components/Diff`): unified format. Added and removed lines use a tinted background and a `+`/`−` mark, so colour is never the only signal.
- **Buttons:** Allow (primary), Always allow (secondary, only when the CLI offers it), Deny (ghost), hint `Enter allow · Esc deny`. Enter and Esc work only while the card itself has focus.
- **After the answer** the card folds into one row (`features/session/DecisionRow`): tool, path, counts, state (`Allowed`, `Denied`, `Canceled`). Clicking the row rereads the diff.

## States implemented

| State                                              | How                                                                         |
| -------------------------------------------------- | --------------------------------------------------------------------------- |
| Waiting                                            | Card with preview; the session shows "Needs you".                           |
| Full diff open                                     | `Show full diff` / `Hide full diff` toggle.                                 |
| Keyboard focus                                     | Focus ring only from the keyboard.                                          |
| Applying                                           | Same size; Allow shows a spinner and "Allowing…"; other buttons disabled.   |
| Allowed / Denied / Canceled                        | Folded row. `Canceled` when the turn ends while the request was still open. |
| Couldn't send the answer                           | Danger note, buttons become `Try again` and `Deny`.                         |
| Too large (more than 2000 changed lines)           | A sentence and `Show anyway` instead of the diff.                           |
| More than one request waiting                      | Cards stack in order; each is answered on its own.                          |
| Tools that are not file edits (`Bash`, and others) | Same card with the plain target text instead of a diff.                     |

## Deviations from the approved states, and why

Luna never reads project files, and the renderer only gets the CLI's tool input. So:

- **No real line numbers or `@@` headers.** Hunks are labelled `Hunk N of M`; there is no line-number gutter.
- **`Edit` diff is the snippet only** (`old_string` → `new_string`, unchanged lines as context), not the whole file.
- **No `new` tag on `Write`**, because Luna cannot tell a new file from an overwrite. A `Write` shows all lines as additions.
- **Not implemented yet (needs a new IPC or CLI data):** "file changed on disk", binary files, several files in one request, `applied` vs `couldn't write the file`. The folded row says `Allowed`, because Luna only knows the answer was delivered; the CLI does the write and reports the result in its own tool row.
- A failed **send** is shown (`Couldn't send your answer`); a failed **write** is not.
- The tool row of the same call is still shown above the card, so the file appears twice until the CLI result is linked to the request.

## Open

- Link a permission request to its tool call so the duplicate row disappears and `Applied` / `Couldn't write` can be shown.
- Decide whether the card takes focus when it appears (today it does not; Tab does not reach it).
