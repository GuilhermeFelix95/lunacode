/** One node of `Accessibility.getFullAXTree`, reduced to what the snapshot needs. */
export interface AxNode {
  nodeId: string;
  ignored?: boolean;
  role?: { value?: unknown };
  name?: { value?: unknown };
  value?: { value?: unknown };
  properties?: { name?: string; value?: { value?: unknown } }[];
  childIds?: string[];
  backendDOMNodeId?: number;
}

export interface Snapshot {
  /** The page as indented text; interactive elements carry a `[@eN]` ref. */
  text: string;
  /** ref (`e1`) to the DOM node it points at. */
  refs: Map<string, number>;
}

const INTERACTIVE = new Set([
  'button',
  'image',
  'link',
  'textbox',
  'searchbox',
  'combobox',
  'checkbox',
  'radio',
  'switch',
  'slider',
  'spinbutton',
  'tab',
  'menuitem',
  'option',
  'listbox',
]);
const SKIPPED = new Set(['none', 'generic', 'InlineTextBox', 'LineBreak']);
const MAX_LINES = 600;
const MAX_TEXT = 200;

/** The states an agent needs to read: whether a box is ticked, a control is usable, a menu is open. */
function states(node: AxNode): string {
  const out: string[] = [];
  for (const { name, value } of node.properties ?? []) {
    const v = value?.value;
    if (name === 'checked')
      out.push(v === true || v === 'true' ? 'checked' : v === 'mixed' ? 'mixed' : 'unchecked');
    else if (name === 'expanded') out.push(v === true ? 'expanded' : 'collapsed');
    else if (name === 'selected' && v === true) out.push('selected');
    else if (name === 'disabled' && v === true) out.push('disabled');
  }
  return out.join(' ');
}

const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const clip = (s: string): string => (s.length > MAX_TEXT ? `${s.slice(0, MAX_TEXT)}…` : s);

/** Turns the accessibility tree into text an agent can read, numbering what it can act on. */
/** Pages inside iframes come after the main page, each under a `frame` line. */
export function buildSnapshot(
  nodes: AxNode[],
  frames: { url: string; nodes: AxNode[] }[] = [],
): Snapshot {
  let byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const refs = new Map<string, number>();
  const lines: string[] = [];
  let count = 0;

  const visit = (node: AxNode, depth: number): void => {
    if (lines.length >= MAX_LINES) return;
    const role = str(node.role?.value);
    const name = clip(str(node.name?.value));
    const value = clip(str(node.value?.value));
    const show = !node.ignored && !SKIPPED.has(role) && (name !== '' || INTERACTIVE.has(role));
    let childDepth = depth;
    if (show && role !== 'StaticText') {
      let line = `${'  '.repeat(depth)}- ${role}`;
      if (name) line += ` "${name}"`;
      if (value) line += ` value="${value}"`;
      const state = states(node);
      if (state) line += ` (${state})`;
      if (INTERACTIVE.has(role) && node.backendDOMNodeId !== undefined) {
        count += 1;
        refs.set(`e${count}`, node.backendDOMNodeId);
        line += ` [@e${count}]`;
      }
      lines.push(line);
      childDepth = depth + 1;
    } else if (show && role === 'StaticText') {
      lines.push(`${'  '.repeat(depth)}- text "${name}"`);
    }
    for (const id of node.childIds ?? []) {
      const child = byId.get(id);
      if (child) visit(child, childDepth);
    }
  };

  const root = nodes[0];
  if (root) visit(root, 0);
  for (const frame of frames) {
    const frameRoot = frame.nodes[0];
    if (!frameRoot || lines.length >= MAX_LINES) continue;
    byId = new Map(frame.nodes.map((n) => [n.nodeId, n]));
    lines.push(`- frame <${clip(frame.url)}>`);
    visit(frameRoot, 1);
  }
  if (lines.length >= MAX_LINES) lines.push('- … (page truncated)');
  return { text: lines.join('\n'), refs };
}
