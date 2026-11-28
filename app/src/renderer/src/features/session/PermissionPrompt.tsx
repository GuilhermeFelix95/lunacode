import { useTranslation } from 'react-i18next';
import type { PermissionRequest } from '@luna/shared';
import { useSessionStore } from './session.store';
import styles from './SessionView.module.css';

export function PermissionPrompt({
  localId,
  request,
}: {
  localId: string;
  request: PermissionRequest;
}) {
  const { t } = useTranslation();
  const respond = useSessionStore((s) => s.respond);

  return (
    <div
      className={styles.permission}
      role="alertdialog"
      aria-label={t('session.permission.title')}
    >
      <strong>{request.title ?? t('session.permission.wants', { tool: request.toolName })}</strong>
      <pre className={styles.code}>{JSON.stringify(request.input, null, 2)}</pre>
      <div className={styles.actions}>
        <button
          type="button"
          onClick={() => void respond(localId, request.id, { behavior: 'allow' })}
        >
          {t('session.permission.allow')}
        </button>
        {request.canAlwaysAllow && (
          <button
            type="button"
            onClick={() =>
              void respond(localId, request.id, { behavior: 'allow', alwaysAllow: true })
            }
          >
            {t('session.permission.alwaysAllow')}
          </button>
        )}
        <button
          type="button"
          onClick={() => void respond(localId, request.id, { behavior: 'deny' })}
        >
          {t('session.permission.deny')}
        </button>
      </div>
    </div>
  );
}
