import type { BrowserControl, ToolContent } from './browser-control.service';

export interface Tool<C = BrowserControl> {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run(control: C, args: Record<string, unknown>): Promise<ToolContent[]>;
}

export const object = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
});
export const text = (description: string) => ({ type: 'string', description });
export const noArgs = object({});

export const arg = (args: Record<string, unknown>, key: string): string => {
  const v = args[key];
  if (typeof v !== 'string' || !v) throw new Error(`Missing "${key}".`);
  return v;
};

const tabId = (args: Record<string, unknown>): number => {
  const v = args['id'];
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new Error('Missing "id".');
  return v;
};

export const TOOLS: Tool[] = [
  {
    name: 'browser_navigate',
    description: "Open an http(s) address in the project's Luna browser panel.",
    inputSchema: object({ url: text('Address, e.g. localhost:3000') }, ['url']),
    run: (c, a) => c.navigate(arg(a, 'url')),
  },
  {
    name: 'browser_snapshot',
    description:
      'Read the page as text. Elements you can act on carry a ref like [@e3]; use it in browser_click and browser_type. Refs stop working after the page navigates.',
    inputSchema: noArgs,
    run: (c) => c.snapshot(),
  },
  {
    name: 'browser_click',
    description: 'Click an element by its ref from the last browser_snapshot.',
    inputSchema: object({ ref: text('Ref such as @e3') }, ['ref']),
    run: (c, a) => c.click(arg(a, 'ref')),
  },
  {
    name: 'browser_type',
    description: 'Type text into an element by its ref from the last browser_snapshot.',
    inputSchema: object(
      {
        ref: text('Ref such as @e3'),
        text: text('Text to type'),
        submit: { type: 'boolean', description: 'Press Enter afterwards' },
      },
      ['ref', 'text'],
    ),
    run: (c, a) => c.type(arg(a, 'ref'), arg(a, 'text'), a['submit'] === true),
  },
  {
    name: 'browser_hover',
    description:
      'Move the mouse over an element by its ref, to reveal hover menus or captions. Works while the Browser panel is open; then read the page with browser_snapshot.',
    inputSchema: object({ ref: text('Ref such as @e3') }, ['ref']),
    run: (c, a) => c.hover(arg(a, 'ref')),
  },
  {
    name: 'browser_drag',
    description:
      'Drag one element onto another (press, move, release). Each end is a ref from browser_snapshot, or the visible text of an element that has no ref, such as a column header. Works while the Browser panel is open; then read the page with browser_snapshot.',
    inputSchema: object(
      {
        from: text('Ref such as @e3, or the element text'),
        to: text('Ref such as @e4, or the element text'),
      },
      ['from', 'to'],
    ),
    run: (c, a) => c.drag(arg(a, 'from'), arg(a, 'to')),
  },
  {
    name: 'browser_upload',
    description:
      'Choose a file of the project in a file input (the "Choose file" button) by its ref. The path is relative to the project folder; files outside it are refused.',
    inputSchema: object({ ref: text('Ref such as @e3'), path: text('File path in the project') }, [
      'ref',
      'path',
    ]),
    run: (c, a) => c.upload(arg(a, 'ref'), arg(a, 'path')),
  },
  {
    name: 'browser_select',
    description:
      'Choose an option in a dropdown (select) by its ref, giving the option text or value.',
    inputSchema: object({ ref: text('Ref such as @e3'), option: text('Option text or value') }, [
      'ref',
      'option',
    ]),
    run: (c, a) => c.select(arg(a, 'ref'), arg(a, 'option')),
  },
  {
    name: 'browser_dialogs',
    description:
      'Choose how JavaScript dialogs (alert, confirm) are answered from now on in this page: accept (OK, the default) or dismiss (Cancel). Use dismiss to test the "No" path of a confirm. Each dialog is reported after the action that opened it.',
    inputSchema: object(
      { answer: { type: 'string', enum: ['accept', 'dismiss'], description: 'accept or dismiss' } },
      ['answer'],
    ),
    run: async (c, a) => c.dialogs(a['answer'] === 'dismiss' ? 'dismiss' : 'accept'),
  },
  {
    name: 'browser_wait',
    description:
      'Wait until text appears (text) or disappears (textGone), or just wait some seconds (max 30), then read the page like browser_snapshot. Use it after actions that load content asynchronously.',
    inputSchema: object({
      text: text('Text to wait for'),
      textGone: text('Text to wait to disappear'),
      seconds: { type: 'number', description: 'Longest wait, default 10 with text, 1 without' },
    }),
    run: (c, a) =>
      c.wait({
        ...(typeof a['text'] === 'string' && { text: a['text'] }),
        ...(typeof a['textGone'] === 'string' && { textGone: a['textGone'] }),
        ...(typeof a['seconds'] === 'number' && { seconds: a['seconds'] }),
      }),
  },
  {
    name: 'browser_tabs',
    description: 'List the tabs of the browser panel. The active one is marked with *.',
    inputSchema: noArgs,
    run: (c) => c.listTabs(),
  },
  {
    name: 'browser_new_tab',
    description: 'Open a new tab (at most 8) and switch to it. Optionally open an address in it.',
    inputSchema: object({ url: text('Address, e.g. localhost:3000') }),
    run: (c, a) => c.openTab(typeof a['url'] === 'string' && a['url'] ? a['url'] : undefined),
  },
  {
    name: 'browser_select_tab',
    description: 'Switch to a tab by its id from browser_tabs. Take a new snapshot afterwards.',
    inputSchema: object({ id: { type: 'number', description: 'Tab id' } }, ['id']),
    run: (c, a) => c.selectTab(tabId(a)),
  },
  {
    name: 'browser_close_tab',
    description: 'Close a tab by its id from browser_tabs.',
    inputSchema: object({ id: { type: 'number', description: 'Tab id' } }, ['id']),
    run: (c, a) => c.closeTab(tabId(a)),
  },
  {
    name: 'browser_screenshot',
    description: 'Take a PNG screenshot of the page.',
    inputSchema: noArgs,
    run: (c) => c.screenshot(),
  },
  {
    name: 'browser_back',
    description: 'Go back.',
    inputSchema: noArgs,
    run: (c) => c.history('back'),
  },
  {
    name: 'browser_forward',
    description: 'Go forward.',
    inputSchema: noArgs,
    run: (c) => c.history('forward'),
  },
  {
    name: 'browser_reload',
    description: 'Reload the page.',
    inputSchema: noArgs,
    run: (c) => c.history('reload'),
  },
];

const PROTOCOL = '2025-03-26';

interface RpcRequest {
  id?: unknown;
  method?: unknown;
  params?: unknown;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/**
 * Answers one MCP (JSON-RPC) message. Returns null for notifications, which get no reply.
 * `control` is looked up lazily so that a page is only opened when a tool actually runs.
 */
export async function handleMcp<C = BrowserControl>(
  message: unknown,
  control: () => C,
  tools: Tool<C>[] = TOOLS as unknown as Tool<C>[],
  serverName = 'luna-app-browser',
): Promise<Record<string, unknown> | null> {
  if (!isObject(message)) return rpcError(null, -32600, 'Invalid request');
  const { id, method, params } = message as RpcRequest;
  if (id === undefined) return null;
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id, result });

  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion: PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: serverName, version: '1' },
      });
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({
        tools: tools.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
        })),
      });
    case 'tools/call': {
      const p = isObject(params) ? params : {};
      const tool = tools.find((t) => t.name === p['name']);
      if (!tool) return rpcError(id, -32602, 'Unknown tool');
      try {
        const args = isObject(p['arguments']) ? p['arguments'] : {};
        return reply({ content: await tool.run(control(), args) });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The action failed.';
        return reply({ content: [{ type: 'text', text: message }], isError: true });
      }
    }
    default:
      return rpcError(id, -32601, 'Method not found');
  }
}

function rpcError(id: unknown, code: number, message: string): Record<string, unknown> {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}
