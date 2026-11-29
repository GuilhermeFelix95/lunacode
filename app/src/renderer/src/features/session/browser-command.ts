/** `/luna-app-browser <task>`: asks the agent to do the task with Luna's browser panel, whatever CLI it runs on. */
export const BROWSER_COMMAND_NAME = 'luna-app-browser';
const COMMAND = /^\/luna-app-browser(?:\s+([\s\S]*))?$/;

export function isBrowserCommand(text: string): boolean {
  return COMMAND.test(text.trim());
}

/** The instructions the CLI receives; the chat only shows what the user typed. */
export function browserPrompt(text: string): string {
  const task = COMMAND.exec(text.trim())?.[1]?.trim() ?? '';
  return [
    "Use the MCP server named luna-app-browser (its tools are named browser_*; some CLIs show it as luna_app_browser) to do this in Luna's browser panel, which the user sees live.",
    'Open the page with browser_navigate when the task names an address, then take a browser_snapshot and use its refs with browser_click and browser_type. Do not use any other browser or web tool for this.',
    'If the tools say the user turned off agent control, tell the user to turn it on in the browser panel and stop.',
    '',
    `Task: ${task || '(none given: ask the user what to do in the browser)'}`,
  ].join('\n');
}
