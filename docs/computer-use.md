# Computer use

Luna ships a built-in plugin that lets the agent in a session see and control apps on your computer. It is Windows only for now.

## How it works

- Luna runs a local MCP server named `luna-app-computer` (loopback only, random token per run, rejects requests that carry an `Origin` header) and hands it to each session.
- A PowerShell/.NET runtime started on demand reads windows through UI Automation and sends input with `SendInput`. Computer Use adds no native addon and makes no network calls itself.
- Tools: `computer_list_apps`, `computer_open_app`, `computer_close_window`, `computer_list_windows`, `computer_get_state`, `computer_screenshot`, `computer_move`, `computer_click`, `computer_type`, `computer_key`, `computer_scroll`, `computer_drag`. `computer_open_app` launches an installed app by its Start menu name (for example "Calculator") and returns its window, so the agent never has to type into the Start menu. Windows Store apps are listed under their real name, not `ApplicationFrameHost`. Element numbers are valid only until the next `computer_get_state` of the same window.

## What you see and control

- While an agent controls the computer, a purple animated border and a **Stop** button appear on the main screen. Press **Ctrl+Alt+Esc** to stop from the keyboard.
- Luna draws its own animated cursor (a purple pointer labelled Luna, with a ripple on clicks) that glides to each target. The real Windows cursor moves with it, because it is the one that clicks.
- After a stop the agent is refused until you send a new message.
- Settings > Plugins: turn the plugin off (it is built in, so it is never uninstalled) and pick a safety level.

| Level              | What it does                                                                                                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unrestricted       | No blocks.                                                                                                                                                                                                |
| Balanced (default) | Blocks password managers, refuses input to admin processes, hides password fields.                                                                                                                        |
| Restricted         | Balanced, plus only apps already open when Luna started, no system tools (cmd, PowerShell, Task Manager, regedit...) and no shortcuts with the Windows key or Alt+F4, and `computer_open_app` is refused. |

## Notes

- The plugin is on by default, with a notice the first time. This is a deliberate exception to "never enable a mode silently": it is a Luna feature, not a CLI permission mode, and the border and Stop button are always visible while it acts.
- Screenshots and element text go to the agent's CLI like any tool result. Luna does not log them.
