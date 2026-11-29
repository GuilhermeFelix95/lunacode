import { describe, expect, it, vi } from 'vitest';
import {
  BrowserService,
  normalizeUrl,
  partitionFor,
  type BrowserViewHandle,
  type ViewState,
} from './browser.service';

const BOUNDS = { x: 1, y: 2, width: 300, height: 400 };

interface FakeView {
  url: string;
  scroll: number;
  handle: BrowserViewHandle;
}

function fakeView(initial: Partial<ViewState> = {}): FakeView {
  let listener: () => void = () => undefined;
  const view: FakeView = {
    url: '',
    scroll: 0,
    handle: {
      load: vi.fn((url: string) => {
        view.url = url;
        listener();
      }),
      setBounds: vi.fn(),
      navigate: vi.fn(),
      state: (): ViewState => ({
        url: view.url,
        title: '',
        canGoBack: false,
        canGoForward: false,
        loading: false,
        failed: false,
        ...initial,
      }),
      getScroll: vi.fn(async () => view.scroll),
      setScroll: vi.fn(),
      onChange: (next: () => void) => {
        listener = next;
      },
      cdp: vi.fn(async () => ({})),
      screenshot: vi.fn(async () => ''),
      takeDialogs: vi.fn(() => []),
      setDialogAnswer: vi.fn(),
      destroy: vi.fn(),
    },
  };
  return view;
}

function setup(now: () => number = () => 0) {
  const views: FakeView[] = [];
  const createView = vi.fn(() => {
    const view = fakeView();
    views.push(view);
    return view.handle;
  });
  const onState = vi.fn();
  return { service: new BrowserService({ createView, onState, now }), views, createView, onState };
}

describe('normalizeUrl', () => {
  it('adds http for local hosts and https for domains', () => {
    expect(normalizeUrl('localhost:3000')).toBe('http://localhost:3000/');
    expect(normalizeUrl('127.0.0.1:5173/app')).toBe('http://127.0.0.1:5173/app');
    expect(normalizeUrl('example.com')).toBe('https://example.com/');
    expect(normalizeUrl('http://example.com/a?b=1')).toBe('http://example.com/a?b=1');
  });

  it('rejects other schemes, bare words and blanks', () => {
    for (const bad of ['', '  ', 'hello', 'file:///etc/passwd', 'javascript:alert(1)', 'a b.com']) {
      expect(normalizeUrl(bad)).toBeNull();
    }
  });
});

describe('partitionFor', () => {
  it('is stable per folder and differs between folders', () => {
    expect(partitionFor('/a')).toBe(partitionFor('/a'));
    expect(partitionFor('/a')).not.toBe(partitionFor('/b'));
    expect(partitionFor('/a')).toMatch(/^persist:luna-browser-[0-9a-f]{16}$/);
  });
});

describe('BrowserService', () => {
  it('creates the page on first show and reuses it afterwards', () => {
    const { service, createView, views } = setup();
    service.show('/p', BOUNDS);
    service.show('/p', { ...BOUNDS, width: 10 });
    expect(createView).toHaveBeenCalledTimes(1);
    expect(createView).toHaveBeenCalledWith(partitionFor('/p'));
    expect(views[0]?.handle.setBounds).toHaveBeenLastCalledWith({ ...BOUNDS, width: 10 });
  });

  it('navigates only to http(s) addresses', () => {
    const { service, views } = setup();
    service.show('/p', BOUNDS);
    expect(service.navigate('/p', 'localhost:3000')).toBe(true);
    expect(views[0]?.handle.load).toHaveBeenCalledWith('http://localhost:3000/');
    expect(service.navigate('/p', 'file:///x')).toBe(false);
    expect(service.navigate('/other', 'localhost:1')).toBe(false);
  });

  it('frees the page on hide and resumes at the same address and scroll', async () => {
    const { service, views, createView } = setup();
    service.show('/p', BOUNDS);
    service.navigate('/p', 'localhost:3000');
    if (views[0]) views[0].scroll = 420;
    await service.hide('/p');
    expect(views[0]?.handle.destroy).toHaveBeenCalled();

    service.show('/p', BOUNDS);
    expect(createView).toHaveBeenCalledTimes(2);
    expect(views[1]?.handle.setScroll).toHaveBeenCalledWith(420);
    expect(views[1]?.handle.load).toHaveBeenCalledWith('http://localhost:3000/');
  });

  it('does not keep a page that never loaded anything', async () => {
    const { service, views } = setup();
    service.show('/p', BOUNDS);
    await service.hide('/p');
    service.show('/p', BOUNDS);
    expect(views[1]?.handle.load).not.toHaveBeenCalled();
  });

  it('keeps pages of different folders apart and reports their state', () => {
    const { service, views, onState } = setup();
    service.show('/a', BOUNDS);
    service.show('/b', BOUNDS);
    service.navigate('/b', 'localhost:1');
    expect(views[0]?.handle.load).not.toHaveBeenCalled();
    expect(onState).toHaveBeenLastCalledWith(
      expect.objectContaining({ cwd: '/b', url: 'http://localhost:1/' }),
    );
  });

  it('keeps a page an agent just used when the panel closes, out of sight', async () => {
    let clock = 0;
    const { service, views } = setup(() => clock);
    service.show('/p', BOUNDS);
    service.pageForAgent('/p');
    await service.hide('/p');
    expect(views[0]?.handle.destroy).not.toHaveBeenCalled();
    expect(views[0]?.handle.setBounds).toHaveBeenLastCalledWith({
      x: -4000,
      y: 0,
      width: 1000,
      height: 700,
    });

    clock = 10 * 60_000;
    await service.hide('/p');
    expect(views[0]?.handle.destroy).toHaveBeenCalled();
  });

  it('ignores bounds that arrive after the panel closed', async () => {
    const { service, views } = setup(() => 0);
    service.show('/p', BOUNDS);
    service.pageForAgent('/p');
    await service.hide('/p');
    service.setBounds('/p', { ...BOUNDS, x: 1108, width: 170 });
    expect(views[0]?.handle.setBounds).toHaveBeenLastCalledWith(
      expect.objectContaining({ x: -4000 }),
    );
  });

  it('opens a page out of sight for an agent when the panel was never shown', () => {
    const { service, createView, views } = setup();
    const page = service.pageForAgent('/p');
    expect(createView).toHaveBeenCalledTimes(1);
    expect(page).toBe(views[0]?.handle);
    expect(service.pageForAgent('/p')).toBe(page);
  });

  it('frees pages kept only for an agent, but not the one on screen', async () => {
    const { service, views } = setup();
    service.pageForAgent('/hidden');
    service.show('/shown', BOUNDS);
    service.pageForAgent('/shown');
    await service.releaseAgentPages();
    expect(views[0]?.handle.destroy).toHaveBeenCalled();
    expect(views[1]?.handle.destroy).not.toHaveBeenCalled();
  });

  it('destroys every page when asked to hide all', () => {
    const { service, views } = setup();
    service.show('/a', BOUNDS);
    service.show('/b', BOUNDS);
    service.hideAll();
    expect(
      views.every((v) => (v.handle.destroy as ReturnType<typeof vi.fn>).mock.calls.length),
    ).toBe(true);
  });

  describe('tabs', () => {
    it('starts with one tab and keeps only the active one alive', async () => {
      const { service, views } = setup();
      expect(service.show('/a', BOUNDS)).toMatchObject({ activeTab: 1, tabs: [{ id: 1 }] });
      service.navigate('/a', 'localhost:3000/one');
      expect(await service.tab('/a', 'new', undefined, 'localhost:3000/two')).toBe(true);
      expect(views[0]?.handle.destroy).toHaveBeenCalled();
      expect(views[1]?.url).toBe('http://localhost:3000/two');
      const state = service.tabsFor('/a').list();
      expect(state.tabs.map((t) => t.url)).toEqual([
        'http://localhost:3000/one',
        'http://localhost:3000/two',
      ]);
      expect(state.active).toBe(2);
    });

    it("restores a tab's address and scroll when switching back", async () => {
      const { service, views } = setup();
      service.show('/a', BOUNDS);
      service.navigate('/a', 'localhost:3000/one');
      if (views[0]) views[0].scroll = 90;
      await service.tab('/a', 'new');
      await service.tab('/a', 'select', 1);
      expect(views[2]?.url).toBe('http://localhost:3000/one');
      expect(views[2]?.handle.setScroll).toHaveBeenCalledWith(90);
    });

    it('allows at most 8 tabs and refuses bad addresses', async () => {
      const { service } = setup();
      service.show('/a', BOUNDS);
      expect(await service.tab('/a', 'new', undefined, 'file:///etc/passwd')).toBe(false);
      for (let i = 0; i < 7; i++) expect(await service.tab('/a', 'new')).toBe(true);
      expect(await service.tab('/a', 'new')).toBe(false);
      expect(service.tabsFor('/a').list().tabs).toHaveLength(8);
    });

    it('closes tabs, always leaving one', async () => {
      const { service } = setup();
      service.show('/a', BOUNDS);
      await service.tab('/a', 'new');
      expect(await service.tab('/a', 'close', 2)).toBe(true);
      expect(service.tabsFor('/a').list()).toMatchObject({ active: 1 });
      expect(await service.tab('/a', 'close', 1)).toBe(true);
      const { tabs, active } = service.tabsFor('/a').list();
      expect(tabs).toHaveLength(1);
      expect(active).toBe(tabs[0]?.id);
      expect(await service.tab('/a', 'close', 99)).toBe(false);
    });
  });
});
