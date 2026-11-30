import { useEffect, useState, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowUp,
  Globe,
  LayoutTemplate,
  MousePointer2,
  Pencil,
  Slash,
  Square,
  X,
} from 'lucide-react';
import type { CommandInfo, FileEntry, ImageAttachment } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { EffortPicker } from './EffortPicker';
import { MentionMenu } from './MentionMenu';
import { ModePicker } from './ModePicker';
import { ModelPicker } from './ModelPicker';
import { SlashMenu } from './SlashMenu';
import { BROWSER_COMMAND_NAME, browserPrompt, isBrowserCommand } from './browser-command';
import { COMPUTER_COMMAND, VISUALS_COMMAND, isToolCommand, toolPrompt } from './tool-commands';
import { insertFileMention, mentionQuery } from './file-mention';
import { isPluginCommand, pluginPrompt } from './plugin-command';
import { useSessionStore, type SessionEntry } from './session.store';
import { filterCommands, insertSlashCommand, slashQuery } from './slash-menu';
import { useSessionModels } from './use-session-models';
import styles from './Composer.module.css';

function ChipIcon({ name }: { name: string }) {
  const props = { size: 13, strokeWidth: 1.75, 'aria-hidden': true } as const;
  if (name === COMPUTER_COMMAND.name) return <MousePointer2 {...props} />;
  if (name === BROWSER_COMMAND_NAME) return <Globe {...props} />;
  if (name === VISUALS_COMMAND.name) return <LayoutTemplate {...props} />;
  return <Slash {...props} />;
}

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
    if (fallback && (session.draft || session.connected)) {
      void setEffort(session.localId, fallback.id);
    }
  }, [fallback, session.draft, session.connected, session.localId, setEffort]);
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
  const enqueue = useSessionStore((s) => s.enqueue);
  const removeQueued = useSessionStore((s) => s.removeQueued);
  const sendNow = useSessionStore((s) => s.sendNow);
  const interrupt = useSessionStore((s) => s.interrupt);
  const setDraftText = useSessionStore((s) => s.setDraftText);
  const text = session.draftText;
  const [images, setImages] = useState<ImageAttachment[]>([]);
  const [imageError, setImageError] = useState(false);
  useEffect(() => {
    setImages([]);
    setImageError(false);
  }, [session.localId]);
  const addImages = (files: FileList | File[]): void => {
    for (const file of Array.from(files)) {
      if (
        !['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type) ||
        file.size > 10 * 1024 * 1024
      ) {
        setImageError(true);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        const data = reader.result.split(',')[1];
        if (data)
          setImages((current) => [
            ...current,
            { mimeType: file.type as ImageAttachment['mimeType'], data },
          ]);
      };
      reader.onerror = () => setImageError(true);
      reader.readAsDataURL(file);
    }
  };
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [caret, setCaret] = useState(text.length);
  const query = slashQuery(text, caret);
  const listed = useQuery({
    queryKey: session.draft
      ? ['cli', session.cliId, session.cwd, 'commands']
      : ['session', session.localId, 'commands'],
    queryFn: () =>
      session.draft
        ? luna.session.listCommandsFor(session.cliId, session.cwd)
        : luna.session.listCommands(session.localId),
    enabled: query !== null && !session.restoring && !session.restoreError,
    staleTime: 30_000,
  });
  const browserCommand: CommandInfo = {
    name: BROWSER_COMMAND_NAME,
    insert: `/${BROWSER_COMMAND_NAME} `,
    description: t('slash.browserDescription'),
    argumentHint: t('slash.browserHint'),
    origin: 'luna',
  };
  const computer = useQuery({ queryKey: ['computer'], queryFn: () => luna.computer.get() });
  const lunaCommands: CommandInfo[] = [
    ...(computer.data?.enabled
      ? [
          {
            name: COMPUTER_COMMAND.name,
            insert: `/${COMPUTER_COMMAND.name} `,
            description: t('slash.computerDescription'),
            argumentHint: t('slash.browserHint'),
            origin: 'luna' as const,
          },
        ]
      : []),
    browserCommand,
    {
      name: VISUALS_COMMAND.name,
      insert: `/${VISUALS_COMMAND.name} `,
      description: t('slash.visualsDescription'),
      argumentHint: t('slash.browserHint'),
      origin: 'luna' as const,
    },
  ];
  const matches =
    query === null ? [] : filterCommands([...(listed.data ?? []), ...lunaCommands], query);
  const mention = query === null ? mentionQuery(text, caret) : null;
  const mentionDir =
    mention && mention.query.includes('/')
      ? mention.query.slice(0, mention.query.lastIndexOf('/'))
      : '';
  const mentionPrefix = mentionDir
    ? mention!.query.slice(mentionDir.length + 1)
    : (mention?.query ?? '');
  const dirFiles = useQuery({
    queryKey: ['fs', 'mention', session.cwd, mentionDir],
    queryFn: () => luna.fs.list(session.cwd, mentionDir),
    enabled: mention !== null && !session.restoring && !session.restoreError,
    staleTime: 10_000,
  });
  const mentionMatches: FileEntry[] = mention
    ? (dirFiles.data ?? [])
        .filter(
          (entry) =>
            !['node_modules', '.git', 'dist', 'out'].includes(entry.name) &&
            entry.name.toLowerCase().includes(mentionPrefix.toLowerCase()),
        )
        .slice(0, 8)
    : [];
  const menuOpen = (matches.length > 0 || mentionMatches.length > 0) && !dismissed;
  const pick = (insert: string): void => {
    setDraftText(session.localId, insertSlashCommand(text, caret, insert));
    setIndex(0);
    setDismissed(true);
  };
  const pickMention = (relativePath: string): void => {
    setDraftText(session.localId, insertFileMention(text, caret, relativePath));
    setIndex(0);
    setDismissed(relativePath.endsWith('/') ? false : true);
  };
  const canSend =
    (text.trim().length > 0 || images.length > 0) && !session.restoring && !session.restoreError;

  const submit = (): void => {
    if (!canSend) return;
    const value = text.trim();
    const attached = images;
    setImages([]);
    setImageError(false);
    setDraftText(session.localId, '');
    // While the agent works the message waits in the queue; otherwise it goes out now.
    const deliver = (outgoing?: string): void =>
      session.busy
        ? enqueue(session.localId, value, outgoing, attached)
        : void send(session.localId, value, outgoing, attached);
    if (isPluginCommand(value)) {
      void luna.plugins.drafts().then((r) => deliver(pluginPrompt(value, r.dir, r.docs)));
      return;
    }
    if (isBrowserCommand(value)) {
      deliver(browserPrompt(value));
      return;
    }
    for (const command of [COMPUTER_COMMAND, VISUALS_COMMAND]) {
      if (isToolCommand(command, value)) {
        deliver(toolPrompt(command, value));
        return;
      }
    }
    deliver();
  };

  // A picked command shows as a chip; the draft keeps it as the leading `/name `.
  const known = [...(listed.data ?? []), ...lunaCommands];
  const lead = /^\s*[/$]([^\s/$]+) /.exec(text);
  const chip = lead ? known.find((c) => c.name === lead[1]) : undefined;
  const prefix = chip && lead ? lead[0] : '';
  const rest = text.slice(prefix.length);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (
      chip &&
      e.key === 'Backspace' &&
      e.currentTarget.selectionStart === 0 &&
      e.currentTarget.selectionEnd === 0
    ) {
      e.preventDefault();
      setDraftText(session.localId, rest);
      return;
    }
    if (menuOpen) {
      const count = matches.length > 0 ? matches.length : mentionMatches.length;
      const at = Math.min(index, count - 1);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        setIndex((at + step + count) % count);
        return;
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        if (matches.length > 0) {
          const chosen = matches[at];
          if (chosen) pick(chosen.insert);
        } else {
          const chosen = mentionMatches[at];
          if (chosen) {
            const path = mentionDir ? `${mentionDir}/${chosen.name}` : chosen.name;
            pickMention(chosen.kind === 'dir' ? `${path}/` : path);
          }
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissed(true);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className={styles.wrap}>
      <div
        className={styles.box}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          addImages(e.dataTransfer.files);
        }}
      >
        {menuOpen && matches.length > 0 && (
          <SlashMenu
            commands={matches}
            index={Math.min(index, matches.length - 1)}
            onPick={(c) => pick(c.insert)}
          />
        )}
        {menuOpen && matches.length === 0 && mentionMatches.length > 0 && (
          <MentionMenu
            entries={mentionMatches}
            dir={mentionDir}
            index={Math.min(index, mentionMatches.length - 1)}
            onPick={pickMention}
          />
        )}
        {session.queue.length > 0 && (
          <ul className={styles.queue} aria-label={t('session.queue.title')}>
            {session.queue.map((q) => (
              <li key={q.id} className={styles.queued}>
                <span className={styles.queuedText}>{q.text}</span>
                <Button
                  variant="secondary"
                  iconOnly
                  aria-label={t('session.queue.edit')}
                  title={t('session.queue.edit')}
                  onClick={() => {
                    setDraftText(session.localId, q.text);
                    removeQueued(session.localId, q.id);
                  }}
                >
                  <Pencil size={13} strokeWidth={1.75} aria-hidden="true" />
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void sendNow(session.localId, q.id)}
                  disabled={!session.busy}
                >
                  {t('session.queue.sendNow')}
                </Button>
                <Button
                  variant="secondary"
                  iconOnly
                  aria-label={t('session.queue.remove')}
                  title={t('session.queue.remove')}
                  onClick={() => removeQueued(session.localId, q.id)}
                >
                  <X size={14} strokeWidth={2} aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {images.length > 0 && (
          <div className={styles.images}>
            {images.map((image, i) => (
              <div className={styles.image} key={i}>
                <img src={`data:${image.mimeType};base64,${image.data}`} alt={t('session.image')} />
                <button
                  type="button"
                  aria-label={t('session.removeImage')}
                  onClick={() => setImages((current) => current.filter((_, index) => index !== i))}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
        {imageError && <p role="alert">{t('session.imageError')}</p>}
        <div className={styles.field}>
          {chip && (
            <span className={styles.chip} data-luna={chip.origin === 'luna' || undefined}>
              <ChipIcon name={chip.name} />
              <span className={styles.chipName}>{chip.name}</span>
              <button
                type="button"
                className={styles.chipRemove}
                aria-label={t('session.removeCommand')}
                title={t('session.removeCommand')}
                onClick={() => setDraftText(session.localId, rest)}
              >
                <X size={12} strokeWidth={2} aria-hidden="true" />
              </button>
            </span>
          )}
          <textarea
            className={styles.input}
            disabled={session.restoring || Boolean(session.restoreError)}
            rows={1}
            value={rest}
            onChange={(e) => {
              setDraftText(session.localId, prefix + e.target.value);
              setCaret(prefix.length + e.currentTarget.selectionStart);
              setIndex(0);
              setDismissed(false);
            }}
            onKeyDown={onKeyDown}
            onSelect={(e) => setCaret(prefix.length + e.currentTarget.selectionStart)}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files);
              if (files.length) {
                e.preventDefault();
                addImages(files);
              }
            }}
            placeholder={chip ? '' : t('session.placeholder', { cli: cliName })}
            aria-label={t('session.placeholder', { cli: cliName })}
          />
        </div>
        <div className={styles.bar}>
          <ModeSelect session={session} />
          <ModelPicker session={session} />
          <EffortSelect session={session} />
          <span className={styles.spacer} />
          {session.context && session.context.max > 0 && (
            <span
              className={styles.contextBadge}
              title={t('session.contextUsage', {
                used: session.context.used.toLocaleString(),
                max: session.context.max.toLocaleString(),
                pct: Math.round((session.context.used / session.context.max) * 100),
              })}
            >
              {Math.round((session.context.used / session.context.max) * 100)}%
            </span>
          )}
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
