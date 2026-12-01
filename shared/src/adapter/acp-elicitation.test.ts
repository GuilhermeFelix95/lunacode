import { describe, expect, it } from 'vitest';
import { acpForm, acpFormResponse } from './acp-elicitation';

describe('ACP question forms', () => {
  it('maps visible labels to protocol values and preserves multi-select choices', () => {
    const form = acpForm({
      mode: 'form',
      requestedSchema: {
        type: 'object',
        properties: {
          pm: {
            type: 'string',
            title: 'Package manager',
            oneOf: [
              { const: 'npm', title: 'NPM' },
              { const: 'pnpm', title: 'PNPM' },
            ],
          },
          features: {
            type: 'array',
            title: 'Features',
            items: { type: 'string', enum: ['a', 'b'] },
          },
        },
      },
    });
    expect(form).not.toBeNull();
    if (!form) throw new Error('Expected form');
    expect(
      acpFormResponse(form.fields, {
        behavior: 'allow',
        answerLists: {
          'Package manager (pm)': ['PNPM'],
          'Features (features)': ['a', 'b'],
        },
      }),
    ).toEqual({ action: 'accept', content: { pm: 'pnpm', features: ['a', 'b'] } });
    expect(acpFormResponse(form.fields, { behavior: 'deny' })).toEqual({ action: 'decline' });
  });
  it('declines unsupported URL or non-string forms', () => {
    expect(acpForm({ mode: 'url' })).toBeNull();
    expect(
      acpForm({
        mode: 'form',
        requestedSchema: { type: 'object', properties: { age: { type: 'number' } } },
      }),
    ).toBeNull();
  });

  it('marks fields not in schema.required as optional and omits unanswered optional fields', () => {
    const form = acpForm({
      mode: 'form',
      requestedSchema: {
        type: 'object',
        required: ['choice'],
        properties: {
          choice: { type: 'string', title: 'Choice', enum: ['yes', 'no'] },
          notes: { type: 'string', title: 'Notes' },
        },
      },
    });
    expect(form?.questions).toMatchObject([
      { question: 'Choice (choice)', required: true },
      { question: 'Notes (notes)', required: false, allowOther: true, options: [] },
    ]);
    expect(
      acpFormResponse(form!.fields, {
        behavior: 'allow',
        answerLists: { 'Choice (choice)': ['yes'] },
      }),
    ).toEqual({ action: 'accept', content: { choice: 'yes' } });
  });
});
