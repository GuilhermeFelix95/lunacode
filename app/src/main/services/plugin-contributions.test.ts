import { describe, expect, it } from 'vitest';
import {
  assetUrl,
  isRelativeInside,
  panelFile,
  parseCommands,
  parsePanels,
  parsePanelScripts,
  parseThemes,
} from './plugin-contributions';

describe('isRelativeInside', () => {
  it('accepts relative paths and rejects escapes', () => {
    expect(isRelativeInside('themes/a.css')).toBe(true);
    expect(isRelativeInside('../a.css')).toBe(false);
    expect(isRelativeInside('a/../../b.css')).toBe(false);
    expect(isRelativeInside('/etc/a.css')).toBe(false);
    expect(isRelativeInside('C:\\a.css')).toBe(false);
  });
});

describe('assetUrl', () => {
  it('builds an encoded luna-plugin URL', () => {
    expect(assetUrl('p', 'themes\\my file.css')).toBe('luna-plugin://p/themes/my%20file.css');
  });
});

describe('parseThemes', () => {
  const theme = {
    id: 'night',
    label: 'Night',
    css: ['t/night.css', '../x.css', 'script.js'],
    tokens: {
      dark: {
        '--color-bg': '#101010',
        color: 'red',
        '--bad': 'url(http://x)',
        '--bad2': 'red; background: blue',
        '--bad3': '/* x */',
      },
      light: { '--color-bg': '#fff' },
    },
  };

  it('keeps valid tokens and css files only', () => {
    const [t] = parseThemes('p', { themes: [theme] });
    expect(t).toEqual({
      pluginId: 'p',
      id: 'night',
      label: 'Night',
      css: ['luna-plugin://p/t/night.css'],
      tokens: { dark: { '--color-bg': '#101010' }, light: { '--color-bg': '#fff' } },
    });
  });

  it('drops invalid and duplicate themes', () => {
    const list = [theme, theme, { id: 'x' }, 'str', { id: 'bad id', label: 'L' }];
    expect(parseThemes('p', { themes: list })).toHaveLength(1);
    expect(parseThemes('p', {})).toEqual([]);
  });
});

describe('parseCommands', () => {
  it('keeps valid commands and drops the rest', () => {
    const list = [
      { id: 'hello', title: 'Say hello' },
      { id: 'hello', title: 'Duplicate' },
      { id: 'no-title' },
      { id: 'long', title: 'x'.repeat(61) },
    ];
    expect(parseCommands('p', { commands: list })).toEqual([
      { pluginId: 'p', id: 'hello', title: 'Say hello', keybinding: null },
    ]);
  });

  it('keeps only Ctrl+Alt keybindings', () => {
    const keys = [
      'Ctrl+Alt+R',
      'Ctrl+Alt+Shift+7',
      'Ctrl+Alt+F5',
      'Ctrl+K',
      'Alt+R',
      'Ctrl+Alt+rr',
      'Ctrl+Alt+F13',
    ];
    const list = keys.map((k, i) => ({ id: 'c' + i, title: 'T', keybinding: k }));
    const got = parseCommands('p', { commands: list }).map((x) => x.keybinding);
    expect(got).toEqual(['Ctrl+Alt+R', 'Ctrl+Alt+Shift+7', 'Ctrl+Alt+F5', null, null, null, null]);
  });
});

describe('parsePanels', () => {
  const panel = (over: object = {}) => ({
    id: 'main',
    title: 'Main',
    html: 'ui/panel.html',
    ...over,
  });
  const parse = (panels: unknown) => parsePanels('p', { panels });

  it('keeps a valid panel and builds its URL', () => {
    expect(parse([panel()])).toEqual([
      { pluginId: 'p', id: 'main', title: 'Main', url: 'luna-plugin://p/ui/panel.html' },
    ]);
  });

  it('drops entries with bad ids, titles, duplicates or pages', () => {
    const bad = [
      panel({ id: 'a b' }),
      panel({ title: ' ' }),
      panel({ html: '../x.html' }),
      panel({ html: '/abs/x.html' }),
      panel({ html: 'x.js' }),
      panel({ html: 5 }),
      'text',
    ];
    expect(parse(bad)).toEqual([]);
    expect(parse([panel(), panel({ html: 'other.html' })])).toHaveLength(1);
    expect(parse('nope')).toEqual([]);
  });
});

describe('panelFile', () => {
  it('normalises separators and rejects non-HTML or escaping paths', () => {
    expect(panelFile('a\\b.html')).toBe('a/b.html');
    expect(panelFile('./p.htm')).toBe('p.htm');
    expect(panelFile('p.css')).toBeNull();
    expect(panelFile('../p.html')).toBeNull();
  });
});

describe('parsePanelScripts', () => {
  it('collects valid .js files of valid panels, up to 5 per panel', () => {
    const panels = [
      {
        id: 'a',
        title: 'A',
        html: 'a.html',
        scripts: ['a.js', './sub\\b.js', '../x.js', 'c.css', 7],
      },
      {
        id: 'b',
        title: 'B',
        html: 'b.html',
        scripts: ['1.js', '2.js', '3.js', '4.js', '5.js', '6.js'],
      },
      { id: 'bad id', title: 'C', html: 'c.html', scripts: ['c.js'] },
    ];
    expect(parsePanelScripts({ panels })).toEqual([
      'a.js',
      'sub/b.js',
      '1.js',
      '2.js',
      '3.js',
      '4.js',
      '5.js',
    ]);
    expect(parsePanelScripts({})).toEqual([]);
  });
});
