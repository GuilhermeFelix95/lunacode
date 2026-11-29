import { describe, expect, it } from 'vitest';
import { COMPUTER_COMMAND, VISUALS_COMMAND, isToolCommand, toolPrompt } from './tool-commands';

describe('tool commands', () => {
  it('recognises only the exact command', () => {
    expect(isToolCommand(COMPUTER_COMMAND, '/luna-app-computer open the calculator')).toBe(true);
    expect(isToolCommand(VISUALS_COMMAND, ' /luna-app-visuals')).toBe(true);
    expect(isToolCommand(VISUALS_COMMAND, '/luna-app-computer x')).toBe(false);
    expect(isToolCommand(COMPUTER_COMMAND, '/luna-app-computers x')).toBe(false);
  });

  it('puts the task in the prompt and asks when there is none', () => {
    expect(toolPrompt(VISUALS_COMMAND, '/luna-app-visuals a login page')).toContain(
      'Task: a login page',
    );
    expect(toolPrompt(COMPUTER_COMMAND, '/luna-app-computer')).toContain('ask the user');
  });
});
