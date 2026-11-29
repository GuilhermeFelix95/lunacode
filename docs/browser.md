# Luna browser panel for agents

Luna has a Browser panel in the side panel. Any supported CLI can drive it through a local MCP server named `luna-app-browser` (tools are named `browser_*`; some CLIs show it as `luna_app_browser`). The user watches everything live. Type `/luna-app-browser <task>` in the composer to ask the agent to do a task with it.

## How it works

- The server listens only on loopback and requires a per-run Bearer token. Requests that carry an `Origin` header (a web page) are refused. The agent switch in the panel turns tool calls off without removing the endpoint.
- Each project folder has its own tabs (at most 8) and its own cookie jar, kept between runs and never shared with the user's browser. Only the active tab has a live page.
- Without an open panel the page lives out of sight for 5 minutes after the agent last used it. **Hover and drag use real mouse input, which only reaches the page while the panel is open.** A minimized Luna window gives the page no size, so those two fail.
- Luna never reads or stores credentials; the page's own cookies stay in the partition.

## Reading the page

`browser_snapshot` returns the page as text. Interactive elements carry a ref such as `[@e3]`, used by the tools below. Refs are valid until the next snapshot. The snapshot shows:

- links, buttons, inputs, dropdowns and images (images get a ref so they can be hovered);
- states: checked, disabled, expanded, selected;
- the content of iframes (cross-origin iframes in another process may not appear).

## Tools

| Tool                                                                         | What it does                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `browser_navigate`                                                           | Opens an http(s) address. Other schemes are refused.                                                                                                                                                                                                                                                                      |
| `browser_snapshot`                                                           | Reads the page and assigns refs.                                                                                                                                                                                                                                                                                          |
| `browser_click`, `browser_type`                                              | Click or type into a ref.                                                                                                                                                                                                                                                                                                 |
| `browser_select`                                                             | Chooses a dropdown option by its text or value.                                                                                                                                                                                                                                                                           |
| `browser_hover`                                                              | Moves the mouse over a ref (shows captions and menus). Panel must be open.                                                                                                                                                                                                                                                |
| `browser_drag`                                                               | Drags `from` onto `to`. Each is a ref or the visible text of a plain element. Panel must be open.                                                                                                                                                                                                                         |
| `browser_upload`                                                             | Fills a file input (`ref`) with a file (`path`) of the project folder. Paths outside the project are refused with "Only files inside the project folder can be uploaded."                                                                                                                                                 |
| `browser_dialogs`                                                            | Sets how JavaScript `alert` and `confirm` are answered from now on: `accept` (default) or `dismiss`. Dialogs are answered automatically so the page never freezes, and each one is reported as `(accepted)` or `(dismissed)` after the action that opened it. `prompt` is not supported (Electron does not implement it). |
| `browser_wait`                                                               | Waits for text to appear (`text`) or vanish (`textGone`), or for some seconds (max 30), then snapshots.                                                                                                                                                                                                                   |
| `browser_tabs`, `browser_new_tab`, `browser_select_tab`, `browser_close_tab` | Manage tabs.                                                                                                                                                                                                                                                                                                              |
| `browser_screenshot`                                                         | PNG of the visible page.                                                                                                                                                                                                                                                                                                  |
| `browser_back`, `browser_forward`, `browser_reload`                          | History and reload.                                                                                                                                                                                                                                                                                                       |

## Known limits

- No `prompt` dialogs; `confirm` is accepted unless `browser_dialogs` is set to `dismiss`.
- Hover and drag need the panel open and the window not minimized.
- Uploads work only for files inside the project folder.
