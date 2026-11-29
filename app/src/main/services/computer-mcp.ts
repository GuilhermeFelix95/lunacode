import type { ComputerControl } from './computer-control.service';
import { arg, noArgs, object, text, type Tool } from './browser-mcp';

const num = (args: Record<string, unknown>, key: string): number => {
  const v = args[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Missing "${key}".`);
  return v;
};

const optNum = (args: Record<string, unknown>, key: string): number | undefined =>
  typeof args[key] === 'number' ? (args[key] as number) : undefined;

/** The element or pixel an action aims at; an element index needs the window it came from. */
const point = (args: Record<string, unknown>) => {
  const hwnd = optNum(args, 'hwnd');
  const index = optNum(args, 'index');
  const x = optNum(args, 'x');
  const y = optNum(args, 'y');
  if (index !== undefined && hwnd === undefined)
    throw new Error('"index" needs the "hwnd" of its window.');
  if (index === undefined && (x === undefined || y === undefined))
    throw new Error('Give an element "index" with its "hwnd", or "x" and "y".');
  return {
    ...(hwnd !== undefined && { hwnd }),
    ...(index !== undefined && { index }),
    ...(x !== undefined && { x }),
    ...(y !== undefined && { y }),
  };
};

const hwnd = { type: 'number', description: 'Window handle from computer_list_windows' };
const target = {
  hwnd,
  index: {
    type: 'number',
    description: 'Element number from the last computer_get_state of this window',
  },
  x: {
    type: 'number',
    description: 'Pixel x (relative to the window when hwnd is given, else the screen)',
  },
  y: { type: 'number', description: 'Pixel y (same reference as x)' },
};

export const COMPUTER_TOOLS: Tool<ComputerControl>[] = [
  {
    name: 'computer_list_apps',
    description: 'List the apps that have a window open on the computer.',
    inputSchema: noArgs,
    run: (c) => c.listApps(),
  },
  {
    name: 'computer_list_windows',
    description:
      'List the open windows with their hwnd, app, title and position. Use the hwnd in the other computer_* tools.',
    inputSchema: noArgs,
    run: (c) => c.listWindows(),
  },
  {
    name: 'computer_open_app',
    description:
      'Open an installed app by name (such as "Calculator") and get its window. Prefer this to driving the Start menu.',
    inputSchema: object({ name: text('App name as shown in the Start menu') }, ['name']),
    run: (c, a) => c.openApp(arg(a, 'name')),
  },
  {
    name: 'computer_get_state',
    description:
      'Read a window: its UI elements as text (interactive ones are numbered) plus a screenshot. Read the state, act, then read it again; element numbers are only valid for the last state of that window.',
    inputSchema: object({ hwnd }, ['hwnd']),
    run: (c, a) => c.state(num(a, 'hwnd')),
  },
  {
    name: 'computer_screenshot',
    description: 'Screenshot of one window (with hwnd) or of the whole screen (without).',
    inputSchema: object({ hwnd }),
    run: (c, a) => c.screenshot(optNum(a, 'hwnd')),
  },
  {
    name: 'computer_click',
    description:
      'Click an element by its number (with its hwnd) or at pixel x,y. Brings the window to the front first.',
    inputSchema: object({
      ...target,
      button: { type: 'string', enum: ['left', 'right', 'middle'] },
      count: { type: 'number', description: '2 for a double click' },
    }),
    run: (c, a) =>
      c.click(point(a), {
        ...(typeof a['button'] === 'string' && { button: a['button'] }),
        ...(typeof a['count'] === 'number' && { count: a['count'] }),
      }),
  },
  {
    name: 'computer_type',
    description:
      'Type text. With an element number (and its hwnd) it clicks that element first; otherwise it types where the focus is.',
    inputSchema: object({ ...target, text: text('Text to type') }, ['text']),
    run: (c, a) => {
      const hasTarget = a['index'] !== undefined || a['x'] !== undefined;
      return c.type({
        ...(hasTarget ? point(a) : optNum(a, 'hwnd') !== undefined ? { hwnd: num(a, 'hwnd') } : {}),
        text: arg(a, 'text'),
      });
    },
  },
  {
    name: 'computer_key',
    description:
      'Press a key or shortcut, such as "Enter", "ctrl+s" or "alt+tab". Names: letters, digits, F1-F12, Enter, Tab, Esc, Space, Backspace, Delete, arrows, Home, End, PageUp, PageDown, ctrl, shift, alt, win.',
    inputSchema: object({ keys: text('Keys joined with +'), hwnd }, ['keys']),
    run: (c, a) => c.key(arg(a, 'keys'), optNum(a, 'hwnd')),
  },
  {
    name: 'computer_close_window',
    description:
      'Close a window the way its close button does. Prefer this to clicking the X or pressing Alt+F4. Says if the window is still open (for example a save prompt).',
    inputSchema: object({ hwnd }, ['hwnd']),
    run: (c, a) => c.closeWindow(num(a, 'hwnd')),
  },
  {
    name: 'computer_move',
    description:
      'Move the pointer to an element or pixel without clicking, to hover (menus, tooltips). Brings the window to the front first.',
    inputSchema: object({ ...target }),
    run: (c, a) => c.move(point(a)),
  },
  {
    name: 'computer_scroll',
    description: 'Scroll at an element or pixel. dy > 0 scrolls down, dx > 0 scrolls right.',
    inputSchema: object({
      ...target,
      dx: { type: 'number', description: 'Wheel notches to the right' },
      dy: { type: 'number', description: 'Wheel notches down' },
    }),
    run: (c, a) => c.scroll(point(a), optNum(a, 'dx') ?? 0, optNum(a, 'dy') ?? 0),
  },
  {
    name: 'computer_drag',
    description: 'Drag from one pixel to another (press, move, release).',
    inputSchema: object(
      {
        hwnd,
        x: { type: 'number', description: 'Start x' },
        y: { type: 'number', description: 'Start y' },
        toX: { type: 'number', description: 'End x' },
        toY: { type: 'number', description: 'End y' },
      },
      ['x', 'y', 'toX', 'toY'],
    ),
    run: (c, a) =>
      c.drag(
        { x: num(a, 'x'), y: num(a, 'y') },
        { x: num(a, 'toX'), y: num(a, 'toY') },
        optNum(a, 'hwnd'),
      ),
  },
];
