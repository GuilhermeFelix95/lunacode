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
      destroy: vi.fn(),
    },
  };
  return view;
}

function setup() {
  const views: FakeView[] = [];
  const createView = vi.fn(() => {
    const view = fakeView();
    views.push(view);
    return view.handle;
  });
  const onState = vi.fn();
  return { service: new BrowserService({ createView, onState }), views, createView, onState };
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

  it('destroys every page when asked to hide all', () => {
    const { service, views } = setup();
    service.show('/a', BOUNDS);
    service.show('/b', BOUNDS);
    service.hideAll();
    expect(
      views.every((v) => (v.handle.destroy as ReturnType<typeof vi.fn>).mock.calls.length),
    ).toBe(true);
  });
});
