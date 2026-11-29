/** Luna's own tools an agent can be told to use: `/luna-app-computer <task>` and `/luna-app-visuals <task>`. */
export interface ToolCommand {
  name: string;
  /** Instructions the CLI receives, before the task. */
  lines: string[];
}

export const COMPUTER_COMMAND: ToolCommand = {
  name: 'luna-app-computer',
  lines: [
    "Use the MCP server named luna-app-computer (its tools are named computer_*; some CLIs show it as luna_app_computer) to do this on the user's computer, which the user watches live.",
    'Call computer_open_app to start an app, then computer_get_state to read its elements and use their numbers with computer_click, computer_type and computer_key. Do not use any other computer-control tool for this.',
    'If the tools say the user stopped the agent, stop and wait for a new message.',
  ],
};

export const VISUALS_COMMAND: ToolCommand = {
  name: 'luna-app-visuals',
  lines: [
    "Use the MCP server named luna-app-visuals (its tool is show_visual; some CLIs show it as luna_app_visuals) to show this in Luna's Visuals panel, which the user sees next to the chat.",
    'Send one complete, self-contained HTML document (inline CSS and JS, works at phone width). To change a page you showed before, call show_visual again with its id. Do not use any other way to show the page.',
  ],
};

const matcher = (name: string): RegExp => new RegExp(String.raw`^/${name}(?:\s+([\s\S]*))?$`);

export function isToolCommand(command: ToolCommand, text: string): boolean {
  return matcher(command.name).test(text.trim());
}

export function toolPrompt(command: ToolCommand, text: string): string {
  const task = matcher(command.name).exec(text.trim())?.[1]?.trim() ?? '';
  return [...command.lines, '', `Task: ${task || '(none given: ask the user what to do)'}`].join(
    '\n',
  );
}
