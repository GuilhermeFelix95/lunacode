import type { PermissionDecision } from './permissions';

type Obj = Record<string, unknown>;
const object = (value: unknown): Obj =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Obj) : {};

interface Field {
  key: string;
  question: string;
  multi: boolean;
  custom: boolean;
  required: boolean;
  choices: Array<{ label: string; value: string }>;
}

/** Converts ACP choice fields to Luna's question card. Unsupported forms are declined. */
export function acpForm(input: Obj): { questions: Obj[]; fields: Field[] } | null {
  if (input.mode !== 'form') return null;
  const schema = object(input.requestedSchema);
  const properties = object(schema.properties);
  if (schema.type !== 'object') return null;
  const requiredSet = Array.isArray(schema.required)
    ? new Set(schema.required.filter((item): item is string => typeof item === 'string'))
    : null;
  const fields: Field[] = [];
  const questions: Obj[] = [];
  for (const [key, raw] of Object.entries(properties)) {
    if (key.endsWith('_custom') && properties[key.slice(0, -7)]) continue;
    const field = object(raw);
    const multi = field.type === 'array';
    const choiceSchema = multi ? object(field.items) : field;
    if ((!multi && field.type !== 'string') || (multi && choiceSchema.type !== 'string'))
      return null;
    const options = Array.isArray(choiceSchema.oneOf)
      ? choiceSchema.oneOf.map(object).flatMap((choice) =>
          typeof choice.const === 'string'
            ? [
                {
                  value: choice.const,
                  label: typeof choice.title === 'string' ? choice.title : choice.const,
                  ...(typeof choice.description === 'string' && {
                    description: choice.description,
                  }),
                },
              ]
            : [],
        )
      : Array.isArray(choiceSchema.enum)
        ? choiceSchema.enum.flatMap((value) =>
            typeof value === 'string' ? [{ value, label: value }] : [],
          )
        : [];
    const custom = Boolean(properties[`${key}_custom`]) || options.length === 0;
    const isRequired = requiredSet ? requiredSet.has(key) : true;
    const question = `${typeof field.title === 'string' ? field.title : key} (${key})`;
    fields.push({ key, question, multi, custom, required: isRequired, choices: options });
    questions.push({
      question,
      ...(typeof input.message === 'string' && { header: input.message }),
      multiSelect: multi,
      allowOther: custom,
      required: isRequired,
      options,
    });
  }
  return fields.length ? { questions, fields } : null;
}

export function acpFormResponse(fields: Field[], decision: PermissionDecision): Obj {
  if (decision.behavior !== 'allow') return { action: 'decline' };
  const content: Obj = {};
  for (const field of fields) {
    const values =
      decision.answerLists?.[field.question] ??
      (decision.answers?.[field.question] ? [decision.answers[field.question]] : []);
    const selected = values.flatMap(
      (value) => field.choices.find((choice) => choice.label === value)?.value ?? [],
    );
    const custom = values.find((value) => !field.choices.some((choice) => choice.label === value));
    if (field.multi && (selected.length > 0 || field.required)) content[field.key] = selected;
    else if (!field.multi && selected[0] !== undefined) content[field.key] = selected[0];
    else if (!field.multi && custom && field.choices.length && field.choices[0])
      content[field.key] = field.choices[0].value;
    if (custom && field.custom)
      content[field.choices.length ? `${field.key}_custom` : field.key] = custom;
  }
  return { action: 'accept', content };
}
