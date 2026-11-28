import { useEffect, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUp, Square } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { EffortPicker } from './EffortPicker';
import { ModePicker } from './ModePicker';
import { ModelPicker } from './ModelPicker';
import { isPluginCommand, pluginPrompt } from './plugin-command';
import { useSessionStore, type SessionEntry } from './session.store';
import { useSessionModels } from './use-session-models';
import styles from './Composer.module.css';

function ModeSelect({ session }: { session: SessionEntry }) {
  const { data } = useClis();
  const setMode = useSessionStore((s) => s.setPermissionMode);
  const cli = data?.find((c) => c.id === session.cliId);
  if (!cli?.capabilities.switchPermissionMode) return null;

  return (
    <ModePicker
      modes={cli.permissionModes}
      value={session.permissionMode}
      disabled={session.busy || session.restoring || Boolean(session.restoreError)}
      onChange={(id) => void setMode(session.localId, id)}
    />
  );
}

function EffortSelect({ session }: { session: SessionEntry }) {
  const { data } = useClis();
  const setEffort = useSessionStore((s) => s.setEffort);
  const cli = data?.find((c) => c.id === session.cliId);
  const models = useSessionModels(session, Boolean(cli?.capabilities.switchModel));
  const current = models.data?.find((m) => m.id === (session.model ?? 'default'));
  const allowed = current?.supportedEfforts;
  const levels = cli?.effortLevels ?? [];
  const value = session.effort;
  const unsupported = Boolean(value && allowed && !allowed.includes(value));
  const fallback = unsupported
    ? ([...levels]
        .slice(0, levels.findIndex((l) => l.id === value) + 1)
        .reverse()
        .find((l) => allowed?.includes(l.id)) ?? levels.find((l) => allowed?.includes(l.id)))
    : undefined;
  useEffect(() => {
    if (fallback) void setEffort(session.localId, fallback.id);
  }, [fallback, session.localId, setEffort]);
  if (
    !cli?.capabilities.switchEffort ||
    allowed?.length === 0 ||
    cli.effortLevels.length === 0 ||
    session.restoring ||
    session.restoreError
  )
    return null;

  return (
    <EffortPicker
      levels={allowed ? cli.effortLevels.filter((l) => allowed.includes(l.id)) : cli.effortLevels}
      value={fallback?.id ?? session.effort}
      applied={session.appliedEffort}
      onChange={(id) => void setEffort(session.localId, id)}
    />
  );
}

export function Composer({ session, cliName }: { session: SessionEntry; cliName: string }) {
  const { t } = useTranslation();
  const send = useSessionStore((s) => s.send);
  const interrupt = useSessionStore((s) => s.interrupt);
  const setDraftText = useSessionStore((s) => s.setDraftText);
  const text = session.draftText;
  const canSend =
    text.trim().length > 0 && !session.busy && !session.restoring && !session.restoreError;

  const submit = (): void => {
    if (!canSend) return;
    const value = text.trim();
    setDraftText(session.localId, '');
    if (isPluginCommand(value)) {
      void luna.plugins
        .drafts()
        .then((r) => send(session.localId, value, pluginPrompt(value, r.dir, r.docs)));
      return;
    }
    void send(session.localId, value);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.box}>
        <textarea
          className={styles.input}
          disabled={session.restoring || Boolean(session.restoreError)}
          rows={1}
          value={text}
          onChange={(e) => setDraftText(session.localId, e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t('session.placeholder', { cli: cliName })}
          aria-label={t('session.placeholder', { cli: cliName })}
        />
        <div className={styles.bar}>
          <ModeSelect session={session} />
          <ModelPicker session={session} />
          <EffortSelect session={session} />
          <span className={styles.spacer} />
          {session.busy ? (
            <Button
              variant="secondary"
              iconOnly
              aria-label={t('session.stop')}
              title={t('session.stop')}
              onClick={() => void interrupt(session.localId)}
            >
              <Square size={14} strokeWidth={2} aria-hidden="true" />
            </Button>
          ) : (
            <Button
              variant="primary"
              iconOnly
              aria-label={t('session.send')}
              title={t('session.send')}
              disabled={!canSend}
              onClick={submit}
            >
              <ArrowUp size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
