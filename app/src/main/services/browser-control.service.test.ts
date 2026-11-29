import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { BrowserControl, type ControlledPage } from './browser-control.service';
import { buildSnapshot, type AxNode } from './browser-snapshot';
import { handleMcp } from './browser-mcp';

const node = (
  nodeId: string,
  role: string,
  name: string,
  childIds: string[] = [],
  backendDOMNodeId?: number,
): AxNode => ({
  nodeId,
  role: { value: role },
  name: { value: name },
  childIds,
  ...(backendDOMNodeId !== undefined && { backendDOMNodeId }),
});

const TREE: AxNode[] = [
  node('1', 'RootWebArea', 'Shop', ['2', '3', '4', '5']),
  node('2', 'heading', 'Welcome'),
  node('3', 'button', 'Buy now', [], 41),
  node('4', 'textbox', 'Email', [], 42),
  { ...node('5', 'generic', ''), ignored: true },
];

function fakePage(url = 'http://localhost:3000/') {
  let current = url;
  const cdp = vi.fn(async (method: string) => {
    if (method === 'Accessibility.getFullAXTree') return { nodes: TREE };
    if (method === 'DOM.resolveNode') return { object: { objectId: 'obj-1' } };
    if (method === 'DOM.getBoxModel')
      return { model: { content: [10, 20, 30, 20, 30, 40, 10, 40] } };
    return {};
  });
  const page: ControlledPage = {
    load: vi.fn((next: string) => {
      current = next;
    }),
    navigate: vi.fn(),
    state: () => ({
      url: current,
      title: 'Shop',
      canGoBack: false,
      canGoForward: false,
      loading: false,
      failed: false,
    }),
    cdp,
    screenshot: vi.fn(async () => 'PNG'),
    takeDialogs: vi.fn((): string[] => []),
    setDialogAnswer: vi.fn(),
  };
  return { page, cdp, setUrl: (next: string) => (current = next) };
}

const noWait = () => Promise.resolve();

describe('buildSnapshot', () => {
  it('numbers what can be acted on and skips ignored nodes', () => {
    const { text, refs } = buildSnapshot(TREE);
    expect(text).toContain('- button "Buy now" [@e1]');
    expect(text).toContain('- textbox "Email" [@e2]');
    expect(text).not.toContain('generic');
    expect(refs.get('e1')).toBe(41);
    expect(refs.get('e2')).toBe(42);
  });

  it('shows checked, disabled, expanded and selected states', () => {
    const withProps = (id: string, role: string, props: Record<string, unknown>): AxNode => ({
      ...node(id, role, id, [], Number(id.slice(1))),
      properties: Object.entries(props).map(([name, value]) => ({ name, value: { value } })),
    });
    const root = node('r', 'RootWebArea', 'P', ['c1', 'c2', 'c3', 'b1']);
    const { text } = buildSnapshot([
      root,
      withProps('c1', 'checkbox', { checked: true }),
      withProps('c2', 'checkbox', { checked: false }),
      withProps('c3', 'checkbox', { checked: 'mixed' }),
      withProps('b1', 'button', { expanded: false, disabled: true }),
    ]);
    expect(text).toContain('checkbox "c1" (checked)');
    expect(text).toContain('checkbox "c2" (unchecked)');
    expect(text).toContain('checkbox "c3" (mixed)');
    expect(text).toContain('button "b1" (collapsed disabled)');
  });

  it('gives images a ref so they can be hovered', () => {
    const root = node('r', 'RootWebArea', 'P', ['i1']);
    const { text } = buildSnapshot([root, node('i1', 'image', 'Avatar', [], 7)]);
    expect(text).toContain('image "Avatar" [@e1]');
  });

  it('reads iframes after the main page with their own refs', () => {
    const main = [node('r', 'RootWebArea', 'P', ['b']), node('b', 'button', 'Outer', [], 1)];
    const inner = [node('fr', 'RootWebArea', 'F', ['x']), node('x', 'button', 'Inner', [], 2)];
    const { text, refs } = buildSnapshot(main, [{ url: 'http://f/', nodes: inner }]);
    expect(text).toContain('- frame <http://f/>');
    expect(text).toContain('button "Inner" [@e2]');
    expect(refs.get('e2')).toBe(2);
  });

  it('cuts very long pages', () => {
    const many = Array.from({ length: 700 }, (_, i) => node(`n${i}`, 'heading', `H${i}`));
    const root = node(
      'r',
      'RootWebArea',
      'Big',
      many.map((n) => n.nodeId),
    );
    expect(buildSnapshot([root, ...many]).text).toContain('page truncated');
  });
});

describe('BrowserControl', () => {
  /** A page where the element sits at (50, 60) and the mouse either lands or is ignored. */
  function clickPage(landed: boolean) {
    const calls: string[] = [];
    const base = fakePage();
    const cdp = vi.fn(async (method: string, params?: Record<string, unknown>) => {
      calls.push(
        method === 'Input.dispatchMouseEvent' ? `mouse:${String(params?.['type'])}` : method,
      );
      if (method === 'Runtime.callFunctionOn') {
        const fn = String(params?.['functionDeclaration']);
        if (fn.includes('getBoundingClientRect')) return { result: { value: { x: 50, y: 60 } } };
        if (fn.includes('__lunaHit === true')) return { result: { value: landed } };
        calls.push('dom-click');
        return { result: {} };
      }
      return base.page.cdp(method, params);
    });
    return { page: { ...base.page, cdp }, calls };
  }

  it('clicks the element behind a ref with a real mouse click', async () => {
    const { page, calls } = clickPage(true);
    const control = new BrowserControl(page, noWait);
    await control.snapshot();
    await control.click('@e1');
    expect(calls).toEqual(
      expect.arrayContaining(['mouse:mouseMoved', 'mouse:mousePressed', 'mouse:mouseReleased']),
    );
    expect(calls).not.toContain('dom-click');
  });

  it('falls back to a DOM click when the mouse did not land', async () => {
    const { page, calls } = clickPage(false);
    const control = new BrowserControl(page, noWait);
    await control.snapshot();
    await control.click('@e1');
    expect(calls).toContain('dom-click');
  });

  it('tells the agent which dialogs were accepted while it clicked', async () => {
    const { page } = clickPage(true);
    page.takeDialogs = vi.fn(() => ['alert "I am a JS Alert" (accepted)']);
    const control = new BrowserControl(page, noWait);
    await control.snapshot();
    const out = await control.click('@e1');
    expect(JSON.stringify(out)).toContain('Dialogs: alert \\"I am a JS Alert\\" (accepted)');
  });

  it('lets the agent choose to dismiss dialogs', () => {
    const { page } = fakePage();
    const control = new BrowserControl(page, noWait);
    expect(JSON.stringify(control.dialogs('dismiss'))).toContain('dismissed');
    expect(page.setDialogAnswer).toHaveBeenLastCalledWith(false);
    control.dialogs('accept');
    expect(page.setDialogAnswer).toHaveBeenLastCalledWith(true);
  });

  it('moves the mouse over the element behind a ref', async () => {
    const base = fakePage();
    const cdp = vi.fn(async (method: string, params?: Record<string, unknown>) => {
      if (method === 'Runtime.callFunctionOn') return { result: { value: { x: 50, y: 60 } } };
      return base.page.cdp(method, params);
    });
    const control = new BrowserControl({ ...base.page, cdp }, noWait);
    await control.snapshot();
    await control.hover('@e1');
    expect(cdp).toHaveBeenCalledWith(
      'Input.dispatchMouseEvent',
      expect.objectContaining({ type: 'mouseMoved', x: 50, y: 60 }),
    );
  });

  it('drags from one ref to another with a pressed mouse', async () => {
    const base = fakePage();
    const calls: string[] = [];
    const cdp = vi.fn(async (method: string, params?: Record<string, unknown>) => {
      if (method === 'Runtime.callFunctionOn') return { result: { value: { x: 50, y: 60 } } };
      if (method === 'Input.dispatchMouseEvent') calls.push(String(params?.['type']));
      return base.page.cdp(method, params);
    });
    const control = new BrowserControl({ ...base.page, cdp }, noWait);
    await control.snapshot();
    await control.drag('@e1', '@e2');
    expect(calls[1]).toBe('mousePressed');
    expect(calls.at(-1)).toBe('mouseReleased');
    expect(calls.filter((t) => t === 'mouseMoved').length).toBeGreaterThan(2);
  });

  it('finds an element without a ref by its visible text', async () => {
    const base = fakePage();
    const cdp = vi.fn(async (method: string, params?: Record<string, unknown>) => {
      if (method === 'Runtime.evaluate') return { result: { objectId: 'by-text' } };
      if (method === 'Runtime.callFunctionOn') return { result: { value: { x: 5, y: 6 } } };
      return base.page.cdp(method, params);
    });
    const control = new BrowserControl({ ...base.page, cdp }, noWait);
    await control.hover('Column A');
    expect(cdp).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({ objectId: 'by-text' }),
    );
  });

  it('uploads only files that are inside the project', async () => {
    const { page, cdp } = fakePage();
    const root = mkdtempSync(join(tmpdir(), 'luna-up-'));
    writeFileSync(join(root, 'a.txt'), 'x');
    const control = new BrowserControl(page, noWait, undefined, root);
    await control.snapshot();
    await control.upload('@e1', 'a.txt');
    expect(cdp).toHaveBeenCalledWith(
      'DOM.setFileInputFiles',
      expect.objectContaining({ backendNodeId: 41 }),
    );
    await expect(control.upload('@e1', '../outside.txt')).rejects.toThrow(/inside the project/);
    await expect(control.upload('@e1', '../nope/missing.txt')).rejects.toThrow(
      /inside the project/,
    );
    await expect(control.upload('@e1', 'missing.txt')).rejects.toThrow(/no file/);
    await expect(new BrowserControl(page, noWait).upload('@e1', 'a.txt')).rejects.toThrow(
      /not available/,
    );
  });

  it('picks a dropdown option and refuses what is not a dropdown', async () => {
    const base = fakePage();
    let answer = 'ok';
    const cdp = vi.fn(async (method: string, params?: Record<string, unknown>) => {
      if (method === 'Runtime.callFunctionOn') return { result: { value: answer } };
      return base.page.cdp(method, params);
    });
    const control = new BrowserControl({ ...base.page, cdp }, noWait);
    await control.snapshot();
    expect(JSON.stringify(await control.select('@e1', 'Option 2'))).toContain('Selected');
    answer = 'no-option';
    await expect(control.select('@e1', 'Nope')).rejects.toThrow(/no option/);
    answer = 'not-select';
    await expect(control.select('@e1', 'x')).rejects.toThrow(/not a dropdown/);
  });

  it('refuses refs before a snapshot, unknown refs and refs from an older page', async () => {
    const { page, setUrl } = fakePage();
    const control = new BrowserControl(page, noWait);
    await expect(control.click('@e1')).rejects.toThrow(/snapshot first/);
    await control.snapshot();
    await expect(control.click('@e9')).rejects.toThrow(/Unknown ref/);
    setUrl('http://localhost:3000/other');
    await expect(control.click('@e1')).rejects.toThrow(/changed/);
  });

  it('types into a ref and can press Enter', async () => {
    const { page, cdp } = fakePage();
    const control = new BrowserControl(page, noWait);
    await control.snapshot();
    await control.type('@e2', 'a@b.c', true);
    expect(cdp).toHaveBeenCalledWith('DOM.focus', { backendNodeId: 42 });
    expect(cdp).toHaveBeenCalledWith('Input.insertText', { text: 'a@b.c' });
    expect(cdp).toHaveBeenCalledWith(
      'Input.dispatchKeyEvent',
      expect.objectContaining({ type: 'keyDown', key: 'Enter' }),
    );
  });

  it('navigates only to http(s) and forgets refs afterwards', async () => {
    const { page } = fakePage();
    const control = new BrowserControl(page, noWait);
    await expect(control.navigate('file:///etc/passwd')).rejects.toThrow(/http/);
    await control.snapshot();
    await control.navigate('localhost:3000/next');
    expect(page.load).toHaveBeenCalledWith('http://localhost:3000/next');
    await expect(control.click('@e1')).rejects.toThrow(/snapshot first/);
  });
});

describe('BrowserControl wait', () => {
  /** A page whose text becomes "Done" after `after` reads. */
  function slowPage(after: number) {
    const base = fakePage();
    let reads = 0;
    const cdp = vi.fn(async (method: string, params?: Record<string, unknown>) => {
      if (method === 'Runtime.evaluate') {
        reads += 1;
        return { result: { value: reads > after ? 'Done' : 'Loading...' } };
      }
      return base.page.cdp(method, params);
    });
    return { ...base.page, cdp };
  }

  it('waits for text to appear and then reads the page', async () => {
    const control = new BrowserControl(slowPage(3), noWait);
    const out = await control.wait({ text: 'Done' });
    expect(JSON.stringify(out)).toContain('Page:');
  });

  it('waits for text to disappear', async () => {
    const control = new BrowserControl(slowPage(2), noWait);
    await expect(control.wait({ textGone: 'Loading...' })).resolves.toBeDefined();
  });

  it('times out when the text never shows up', async () => {
    const control = new BrowserControl(slowPage(1000), noWait);
    await expect(control.wait({ text: 'Done', seconds: 1 })).rejects.toThrow(/Timed out/);
  });
});

describe('BrowserControl tabs', () => {
  it('lists, opens and switches tabs, then acts on the new page', async () => {
    const first = fakePage();
    const second = fakePage('http://localhost:3000/two');
    let active = first.page;
    const tabs = {
      list: () => ({
        tabs: [
          { id: 1, title: 'One', url: 'http://localhost:3000/' },
          { id: 2, title: '', url: '' },
        ],
        active: active === first.page ? 1 : 2,
      }),
      open: vi.fn(async () => true),
      select: vi.fn(async (id: number) => {
        active = id === 1 ? first.page : second.page;
        return true;
      }),
      close: vi.fn(async () => true),
      page: () => active,
    };
    const control = new BrowserControl(first.page, noWait, tabs);
    expect(JSON.stringify(await control.listTabs())).toContain('* Tab 1');
    await control.snapshot();
    await control.selectTab(2);
    await expect(control.click('@e1')).rejects.toThrow(/snapshot first/);
    await control.snapshot();
    expect(second.cdp).toHaveBeenCalledWith('Accessibility.getFullAXTree');
  });

  it('explains when a tab cannot be opened', async () => {
    const { page } = fakePage();
    const tabs = {
      list: () => ({ tabs: [], active: 0 }),
      open: async () => false,
      select: async () => false,
      close: async () => false,
      page: () => page,
    };
    const control = new BrowserControl(page, noWait, tabs);
    await expect(control.openTab()).rejects.toThrow(/at most 8/);
    await expect(control.selectTab(5)).rejects.toThrow(/no tab 5/);
  });
});

describe('handleMcp', () => {
  const control = () => new BrowserControl(fakePage().page, noWait);

  it('answers initialize and lists the tools', async () => {
    const init = await handleMcp({ jsonrpc: '2.0', id: 1, method: 'initialize' }, control);
    expect(init).toMatchObject({ id: 1, result: { serverInfo: { name: 'luna-app-browser' } } });
    const list = await handleMcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, control);
    const names = (list?.['result'] as { tools: { name: string }[] }).tools.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining(['browser_snapshot', 'browser_click', 'browser_type']),
    );
  });

  it('does not reply to notifications', async () => {
    expect(
      await handleMcp({ jsonrpc: '2.0', method: 'notifications/initialized' }, control),
    ).toBeNull();
  });

  it('reports a failed tool as an error result, not a protocol error', async () => {
    const reply = await handleMcp(
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'browser_click', arguments: { ref: '@e1' } },
      },
      control,
    );
    expect(reply).toMatchObject({ result: { isError: true } });
  });

  it('rejects unknown tools and methods', async () => {
    expect(
      await handleMcp({ id: 4, method: 'tools/call', params: { name: 'nope' } }, control),
    ).toMatchObject({ error: { code: -32602 } });
    expect(await handleMcp({ id: 5, method: 'nope' }, control)).toMatchObject({
      error: { code: -32601 },
    });
  });
});
