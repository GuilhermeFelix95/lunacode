import { describe, expect, it, vi } from 'vitest';

vi.mock('../../ipc/luna', () => ({ luna: {} }));

import { isQuestionsComplete, parseQuestions } from './QuestionCard';

describe('QuestionCard helpers', () => {
  it('enables allowOther when options are empty even if allowOther is false', () => {
    const parsed = parseQuestions({
      questions: [{ question: 'Any notes?', options: [], allowOther: false, required: false }],
    });
    expect(parsed).toEqual([
      {
        question: 'Any notes?',
        multiSelect: false,
        allowOther: true,
        required: false,
        options: [],
      },
    ]);
  });

  it('allows submitting when optional questions are unanswered', () => {
    const parsed = parseQuestions({
      questions: [
        { question: 'Pick one', options: [{ label: 'A' }, { label: 'B' }], required: true },
        { question: 'Optional notes', options: [], required: false },
      ],
    })!;
    expect(isQuestionsComplete(parsed, { 0: ['A'] }, {})).toBe(true);
    expect(isQuestionsComplete(parsed, {}, {})).toBe(false);
  });
});
