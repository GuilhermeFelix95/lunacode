import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { PermissionRequest } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { toolTarget } from './session-state';
import { useSessionStore } from './session.store';
import styles from './ApprovalCard.module.css';

/** Inline approval. Enter allows and Escape denies, only while the card has focus. */
export function ApprovalCard({
  localId,
  request,
}: {
  localId: string;
  request: PermissionRequest;
}) {
  const { t } = useTranslation();
  const respond = useSessionStore((s) => s.respond);
  const target = toolTarget(request.input) || JSON.stringify(request.input, null, 2);

  const allow = (): void => void respond(localId, request.id, { behavior: 'allow' });
  const deny = (): void => void respond(localId, request.id, { behavior: 'deny' });
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter') allow();
    if (e.key === 'Escape') deny();
  };

  return (
    <div
      className={styles.card}
      role="alertdialog"
      tabIndex={0}
      aria-label={t('session.permission.title')}
      onKeyDown={onKeyDown}
    >
      <strong className={styles.title}>
        {request.title ?? t('session.permission.wants', { tool: request.toolName })}
      </strong>
      <pre className={styles.target}>{target}</pre>
      <div className={styles.actions}>
        <Button variant="primary" onClick={allow}>
          {t('session.permission.allow')}
        </Button>
        {request.canAlwaysAllow && (
          <Button
            variant="secondary"
            onClick={() =>
              void respond(localId, request.id, { behavior: 'allow', alwaysAllow: true })
            }
          >
            {t('session.permission.alwaysAllow')}
          </Button>
        )}
        <Button variant="ghost" onClick={deny}>
          {t('session.permission.deny')}
        </Button>
      </div>
    </div>
  );
}
