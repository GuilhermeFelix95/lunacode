# Luna Visuals

Luna Visuals shows a page an agent builds (a UI mockup, prototype, diagram or report) in a tab next to the chat. It works with every supported CLI.

## How it works

- Luna runs a local MCP server named `luna-app-visuals` (loopback only, random token per run, rejects requests that carry an `Origin` header) and hands it to each session.
- The agent calls `show_visual(title, html, id?)` with one complete HTML document. Each call adds a visual; calling again with the same `id` replaces it in place.
- The **Visuals** tab opens by itself when a new visual arrives, even if the right panel was closed.
- Pages are stored per session under Luna's data folder (`visuals/<session>`), at most 50 per session and 512 KB each. Nothing is sent anywhere by Luna.

## The panel

- A list with the title and time of each visual, and a live preview of the selected one.
- Toggle a light or dark preview, and a phone view: the page renders in a 390 px viewport with a device-width `viewport` meta and touch media queries (`hover: none`, `pointer: coarse`) matching.
- **Open in the Luna browser** loads the page in the Browser tab. **Copy HTML** and **Delete** act on the selected visual.

## Safety

- The preview is a sandboxed frame (scripts only, no same-origin access) served from the local server with a Content-Security-Policy: scripts and styles only inline or from cdnjs, jsdelivr and unpkg, fonts from Google Fonts, images only as `data:` or `blob:`. The page cannot make network calls, open frames or submit forms.
- The address the browser uses carries a second random token, so other pages cannot guess it.

## Claude Artifacts

When a tool result contains a Claude Artifact link (`https://claude.ai/artifact/...`), Luna opens that page in its Browser tab. Luna does not render it itself.
