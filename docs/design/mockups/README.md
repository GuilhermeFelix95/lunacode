# Design mockups

Static HTML files, one per approved review. Open them in a browser; no build step. They are the visual record of what was approved, next to the written contract in `docs/design/`.

They are **reference, not source**: the real tokens live in `app/src/renderer/src/styles/tokens.css`. If a mockup and the code disagree, the code wins and the mockup is not updated.

| File                              | What it shows                                              | Written contract                                  |
| --------------------------------- | ---------------------------------------------------------- | ------------------------------------------------- |
| `00-foundations.html`             | Colours, type, spacing, radius, shadows, interaction rules | [foundations.md](../foundations.md)               |
| `00-components.html`              | Components and their states matrix                         | [components.md](../components.md)                 |
| `01-shell-sessions.html`          | Screen 1: shell and parallel sessions                      | [01-shell-sessions.md](../01-shell-sessions.md)   |
| `02-diff-approval-options.html`   | Screen 2: the three layout options (A approved)            | [02-diff-approval.md](../02-diff-approval.md)     |
| `02-diff-approval-states.html`    | Screen 2: every state, dark and light                      | [02-diff-approval.md](../02-diff-approval.md)     |
| `03-explorer-editor-options.html` | Screen 3: the three layout options (A approved)            | [03-explorer-editor.md](../03-explorer-editor.md) |
| `03-explorer-editor-states.html`  | Screen 3: every tree and editor state, dark and light      | [03-explorer-editor.md](../03-explorer-editor.md) |
| `04-git-options.html`             | Screen 4: the three layout options (A approved)            | [04-git.md](../04-git.md)                         |
| `04-git-states.html`              | Screen 4: every state, dark and light                      | [04-git.md](../04-git.md)                         |
| `05-plugins-options.html`         | Screen 5: the three layout options (A approved)            | [05-plugins.md](../05-plugins.md)                 |
| `05-plugins-states.html`          | Screen 5: every state, dark and light                      | [05-plugins.md](../05-plugins.md)                 |
