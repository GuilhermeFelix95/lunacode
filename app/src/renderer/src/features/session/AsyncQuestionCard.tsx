import { useState } from 'react';
import type { AsyncQuestion, PermissionDecision } from '@luna/shared';
import { QuestionCard } from './QuestionCard';
import { useSessionStore } from './session.store';

export function AsyncQuestionCard({
  localId,
  id,
  questions,
}: {
  localId: string;
  id: string;
  questions: AsyncQuestion[];
}) {
  const [done, setDone] = useState(false);
  const send = useSessionStore((s) => s.send);
  const enqueue = useSessionStore((s) => s.enqueue);
  if (done) return null;
  const answer = async (decision: PermissionDecision): Promise<void> => {
    if (decision.behavior === 'allow') {
      const replies = questions.map((q, index) => ({
        questionItemId: JSON.stringify(['request_user_input_async', id, index]),
        question: q.title,
        answer: decision.answers?.[q.title] ?? '',
      }));
      const visible = replies.map((reply) => `${reply.question}: ${reply.answer}`).join('\n');
      const outgoing = `<send_user_message_question_reply>${JSON.stringify(replies)}</send_user_message_question_reply>`;
      if (useSessionStore.getState().sessions[localId]?.busy) enqueue(localId, visible, outgoing);
      else {
        await send(localId, visible, outgoing);
        if (useSessionStore.getState().sessions[localId]?.restoreError)
          throw new Error('Could not send answer');
      }
    }
    setDone(true);
  };
  return (
    <QuestionCard
      localId={localId}
      request={{ id, toolName: 'AskUserQuestion', input: {}, canAlwaysAllow: false }}
      questions={questions.map((q) => ({
        question: q.title,
        multiSelect: false,
        allowOther: true,
        options: q.options.map((label) => ({ label })),
      }))}
      onDecision={answer}
    />
  );
}
