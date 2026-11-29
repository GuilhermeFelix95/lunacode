import { describe, expect, it } from 'vitest';
import { browserPrompt, isBrowserCommand } from './browser-command';

describe('browser command', () => {
  it('recognises only the exact command', () => {
    expect(isBrowserCommand('/luna-app-browser open the docs')).toBe(true);
    expect(isBrowserCommand('  /luna-app-browser')).toBe(true);
    expect(isBrowserCommand('/luna-app-browsers x')).toBe(false);
    expect(isBrowserCommand('please /luna-app-browser')).toBe(false);
  });

  it('puts the task in the prompt and asks when there is none', () => {
    expect(browserPrompt('/luna-app-browser open the docs')).toContain('Task: open the docs');
    expect(browserPrompt('/luna-app-browser')).toContain('ask the user');
  });
});
