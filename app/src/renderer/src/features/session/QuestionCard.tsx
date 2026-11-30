import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PermissionDecision, PermissionRequest } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { useSessionStore } from './session.store';
import styles from './QuestionCard.module.css';

export interface AskQuestion {
  question: string;
  header?: string;
  multiSelect: boolean;
  isSecret?: boolean;
  allowOther: boolean;
  options: { label: string; description?: string }[];
}

/** Reads the CLI's AskUserQuestion input defensively; null when it has no usable question. */
export function parseQuestions(input: Record<string, unknown>): AskQuestion[] | null {
  if (!Array.isArray(input.questions)) return null;
  const out: AskQuestion[] = [];
  for (const raw of input.questions as Record<string, unknown>[]) {
    if (!raw || typeof raw.question !== 'string' || !Array.isArray(raw.options)) return null;
    out.push({
      question: raw.question,
      ...(typeof raw.header === 'string' && { header: raw.header }),
      multiSelect: raw.multiSelect === true,
      ...(raw.isSecret === true && { isSecret: true }),
      allowOther: raw.allowOther !== false,
      options: (raw.options as Record<string, unknown>[]).flatMap((o) =>
        typeof o?.label === 'string'
          ? [
              {
                label: o.label,
                ...(typeof o.description === 'string' && { description: o.description }),
              },
            ]
          : [],
      ),
    });
  }
  return out.length > 0 ? out : null;
}

const OTHER = '\u0000other';

/** Answers a question the CLI asks the user; the chosen labels go back to the CLI. */
export function QuestionCard({
  localId,
  request,
  questions,
  onDecision,
}: {
  localId: string;
  request: PermissionRequest;
  questions: AskQuestion[];
  onDecision?: (decision: PermissionDecision) => Promise<void>;
}) {
  const { t } = useTranslation();
  const respond = useSessionStore((s) => s.respond);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [other, setOther] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const toggle = (q: AskQuestion, value: string): void =>
    setPicked((p) => {
      const cur = p[q.question] ?? [];
      const next = q.multiSelect
        ? cur.includes(value)
          ? cur.filter((v) => v !== value)
          : [...cur, value]
        : [value];
      return { ...p, [q.question]: next };
    });

  const answerFor = (q: AskQuestion): string[] =>
    (picked[q.question] ?? [])
      .map((v) => (v === OTHER ? (other[q.question] ?? '').trim() : v))
      .filter(Boolean);
  const complete = questions.every((q) => answerFor(q).length > 0);

  const send = (decision: PermissionDecision): void => {
    setBusy(true);
    setFailed(false);
    (onDecision ? onDecision(decision) : respond(localId, request.id, decision)).catch(() => {
      setBusy(false);
      setFailed(true);
    });
  };
  const submit = (): void =>
    send({
      behavior: 'allow',
      answers: Object.fromEntries(questions.map((q) => [q.question, answerFor(q).join(', ')])),
      answerLists: Object.fromEntries(questions.map((q) => [q.question, answerFor(q)])),
    });

  return (
    <div className={styles.card} role="group" aria-label={t('session.question.title')}>
      {questions.map((q) => {
        const sel = picked[q.question] ?? [];
        const type = q.multiSelect ? 'checkbox' : 'radio';
        return (
          <fieldset key={q.question} className={styles.group}>
            <legend className={styles.question}>
              {q.header && <span className={styles.chip}>{q.header}</span>}
              {q.question}
            </legend>
            {q.options.map((o) => (
              <label
                key={o.label}
                className={styles.option}
                data-on={sel.includes(o.label) || undefined}
              >
                <input
                  type={type}
                  name={q.question}
                  checked={sel.includes(o.label)}
                  onChange={() => toggle(q, o.label)}
                />
                <span>
                  {o.label}
                  {o.description && <small>{o.description}</small>}
                </span>
              </label>
            ))}
            {q.allowOther && (
              <label className={styles.option} data-on={sel.includes(OTHER) || undefined}>
                <input
                  type={type}
                  name={q.question}
                  checked={sel.includes(OTHER)}
                  onChange={() => toggle(q, OTHER)}
                />
                <span>{t('session.question.other')}</span>
              </label>
            )}
            {sel.includes(OTHER) && (
              <input
                type={q.isSecret ? 'password' : 'text'}
                className={styles.text}
                aria-label={t('session.question.other')}
                value={other[q.question] ?? ''}
                onChange={(e) => setOther((o) => ({ ...o, [q.question]: e.target.value }))}
              />
            )}
          </fieldset>
        );
      })}
      {failed && (
        <p className={styles.failed} role="alert">
          {t('session.permission.failedBody')}
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="primary" disabled={busy || !complete} onClick={submit}>
          {t('session.question.answer')}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => send({ behavior: 'deny' })}>
          {t('session.question.skip')}
        </Button>
      </div>
    </div>
  );
}
