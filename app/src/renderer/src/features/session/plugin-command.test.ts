import { describe, expect, it } from 'vitest';
import { isPluginCommand, pluginPrompt } from './plugin-command';

describe('plugin command', () => {
  it('matches only /plugin as a whole word', () => {
    expect(isPluginCommand('/plugin')).toBe(true);
    expect(isPluginCommand('  /plugin dark theme ')).toBe(true);
    expect(isPluginCommand('/plugins')).toBe(false);
    expect(isPluginCommand('hello /plugin')).toBe(false);
  });

  it('builds instructions with the request and the plugins folder', () => {
    const prompt = pluginPrompt(
      '/plugin tema azul escuro',
      'C:/data/plugins',
      'C:/data/plugins/.docs/plugins.md',
    );
    expect(prompt).toContain('Request: tema azul escuro');
    expect(prompt).toContain('C:/data/plugins/<id>');
    expect(prompt).toContain('NOT a plugin, mod');
    expect(prompt).toContain('C:/data/plugins/.docs/plugins.md');
  });
});
