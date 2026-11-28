/** `/plugin <what to build>`: asks the agent for a Luna plugin, whatever CLI it runs on. */
const COMMAND = /^\/plugin(?:\s+([\s\S]*))?$/;

export function isPluginCommand(text: string): boolean {
  return COMMAND.test(text.trim());
}

/** The instructions the CLI receives; the chat only shows what the user typed. */
export function pluginPrompt(text: string, pluginsDir: string, docsFile: string): string {
  const request = COMMAND.exec(text.trim())?.[1]?.trim() ?? '';
  return [
    'The user wants a LUNA plugin. Luna is the desktop app that runs you. This is NOT a plugin, mod, extension, theme or setting of your own CLI: do not touch your CLI configuration or any of its folders.',
    '',
    `FIRST read Luna's plugin guide at ${docsFile} and follow it exactly, especially the "Keep the layout intact" rules. The summary below only repeats the essentials.`,
    '',
    `Request: ${request || '(none given: ask the user what the plugin should do, then build it)'}`,
    '',
    `Write the plugin as a new folder named after its id inside ${pluginsDir} (that is, ${pluginsDir}/<id>). Create only files inside that folder.`,
    'The folder needs a plugin.json at its root:',
    '{ "id": "<lowercase letters, digits, dots and dashes>", "name": "...", "version": "0.1.0", "apiVersion": 1, "minLunaVersion": "0.0.0", "description": "...", "contributes": { ... } }',
    'The folder name must equal the id.',
    '',
    'Add "categories": [...] to plugin.json, picking from: theme, productivity, git, editor, agents, utilities (a theme MUST include "theme"; Settings > Plugins filters by it). Omit it only when none fits.',
    'For a THEME, add contributes.themes: [{ "id": "...", "label": "...", "css": ["theme.css"], "tokens": { "dark": { "--color-bg": "#..." }, "light": { "--color-bg": "#..." } } }].',
    'Define both dark and light tokens. Overridable tokens: --color-bg, --color-surface, --color-text, --color-text-muted, --color-border, --color-primary, --color-accent, --color-danger, --color-success, --color-warn, --radius-*, --space-*, --font-sans, --font-mono.',
    'Do not style bare elements (button, input, code, pre) and never set padding, margin, size or border-width: that shifts the layout of Luna. Use tokens, plus body background and box-shadow/outline for glow.',
    'Token values are plain CSS values (no semicolons, braces, angle brackets, backslashes or @; no url() or comments). Put images and fonts in theme.css (url() is allowed there, relative to the CSS file). Up to 5 css files per theme, relative paths, no "..". Only .css, images and fonts are served to the UI.',
    '',
    'When the files are written, tell the user to open Settings > Plugins in Luna: the plugin appears under "Detected plugins" and is installed there after a trust warning. Do not claim it is installed or active before that.',
  ].join('\n');
}
