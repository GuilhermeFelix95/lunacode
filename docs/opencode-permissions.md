# OpenCode permissions

Luna mirrors the permission behavior of each CLI. OpenCode has no `--auto` flag on `opencode acp`, so Luna has no "Allow all" mode for it, and what asks for approval is decided by OpenCode's own config.

By default OpenCode's agents allow most tools, so no approval prompt reaches Luna. To get prompts, add `permissions` rules to `opencode.json` (project root or `.opencode/opencode.json`) or to the global `~/.config/opencode/opencode.json`:

```json
{
  "permissions": [
    { "action": "edit", "resource": "*", "effect": "ask" },
    { "action": "shell", "resource": "*", "effect": "ask" }
  ]
}
```

- `effect` is `allow`, `deny` or `ask`; the last matching rule wins.
- `edit` covers `edit`, `write` and `patch`; `shell` replaces the V1 `bash`.
- The V1 key `permission` is not used by OpenCode V2.

With these rules the approval requests show up in Luna with the diff (edits) or the command (shell), and Allow / Deny work as in the other CLIs. Verified with OpenCode 2.4.2.

Sources: <https://opencode.ai/docs/permissions/>, <https://opencode.ai/docs/acp/>
