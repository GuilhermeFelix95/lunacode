import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft, X } from 'lucide-react';
import type { CliSummary, ModelInfo } from '@luna/shared';
import { AgentIcon } from '../../components/AgentIcon/AgentIcon';
import { Button } from '../../components/Button/Button';
import { useOverlay } from '../../components/overlay/overlay';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { useOrchestratorStore } from '../orchestrator/orchestrator.store';
import {
  buildFullTranscript,
  buildFullTranscriptHandoffPrompt,
  buildHandoffBrief,
} from './handoff';
import { useSessionStore, type SessionEntry } from './session.store';
import styles from './HandoffModal.module.css';

type ContextMode = 'focused' | 'full';

function effortsFor(cli: CliSummary | undefined, models: ModelInfo[], modelId: string | null) {
  if (!cli || !cli.capabilities.switchEffort || cli.effortLevels.length === 0) return [];
  const model = modelId ? models.find((m) => m.id === modelId) : undefined;
  if (model?.supportedEfforts) {
    return cli.effortLevels.filter((e) => model.supportedEfforts?.includes(e.id));
  }
  return cli.effortLevels;
}

export function HandoffModal({
  session,
  cliName,
  onClose,
}: {
  session: SessionEntry;
  cliName: string;
  onClose(): void;
}) {
  useOverlay();
  const { t } = useTranslation();
  const { data: clis } = useClis();
  const modelsByCli = useOrchestratorStore((s) => s.modelsByCli);
  const loadingModels = useOrchestratorStore((s) => s.loadingModels);
  const preloadModels = useOrchestratorStore((s) => s.preloadModels);
  const start = useSessionStore((s) => s.start);
  const send = useSessionStore((s) => s.send);

  const installed = useMemo(
    () => (clis ?? []).filter((c) => c.detection.status === 'installed'),
    [clis],
  );
  const defaultTarget = useMemo(() => {
    const other = installed.find((c) => c.id !== session.cliId);
    return other?.id ?? installed[0]?.id ?? session.cliId;
  }, [installed, session.cliId]);

  const [targetCliId, setTargetCliId] = useState(defaultTarget);
  const targetCli = installed.find((c) => c.id === targetCliId);
  const models = modelsByCli[targetCliId] ?? [];
  const isLoadingModels = Boolean(loadingModels[targetCliId]);

  const [modelId, setModelId] = useState<string | null>(() =>
    defaultTarget === session.cliId ? session.model : null,
  );
  const [effortId, setEffortId] = useState<string | null>(() =>
    defaultTarget === session.cliId ? session.effort : null,
  );
  const [permissionMode, setPermissionMode] = useState<string | null>(() => {
    if (defaultTarget === session.cliId && session.permissionMode) return session.permissionMode;
    return installed.find((c) => c.id === defaultTarget)?.permissionModes[0]?.id ?? null;
  });
  const [contextMode, setContextMode] = useState<ContextMode>('focused');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (targetCliId && modelsByCli[targetCliId] === undefined) {
      void preloadModels(targetCliId, session.cwd);
    }
  }, [targetCliId, modelsByCli, preloadModels, session.cwd]);

  const efforts = effortsFor(targetCli, models, modelId);
  const effectiveEffort =
    effortId && efforts.some((e) => e.id === effortId) ? effortId : (efforts[0]?.id ?? null);

  const selectAgent = (cli: CliSummary): void => {
    setTargetCliId(cli.id);
    setModelId(cli.id === session.cliId ? session.model : null);
    setEffortId(cli.id === session.cliId ? session.effort : null);
    setPermissionMode(
      cli.id === session.cliId && session.permissionMode
        ? session.permissionMode
        : (cli.permissionModes[0]?.id ?? null),
    );
  };

  const handleConfirm = async (): Promise<void> => {
    if (submitting) return;
    setSubmitting(true);
    try {
      let prompt: string;
      if (contextMode === 'full') {
        const transcript = buildFullTranscript(session.items, cliName, session.cwd);
        const { path } = await luna.session.saveHandoffTranscript(transcript);
        prompt = buildFullTranscriptHandoffPrompt(path, session.items, cliName, session.cwd, note);
      } else {
        prompt = buildHandoffBrief(session.items, cliName, session.cwd, note);
      }
      await start(targetCliId, session.cwd, permissionMode ?? undefined, {
        model: modelId,
        effort: targetCli?.capabilities.switchEffort ? effectiveEffort : null,
      });
      const id = useSessionStore.getState().activeId;
      onClose();
      if (id) void send(id, t('handoff.shown', { from: cliName }), prompt);
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className={styles.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={t('handoff.title')}
      >
        <div className={styles.head}>
          <div className={styles.titleRow}>
            <div className={styles.headIcon}>
              <ArrowRightLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <h2 className={styles.title}>{t('handoff.title')}</h2>
              <p className={styles.subtitle}>{t('handoff.subtitle', { from: cliName })}</p>
            </div>
          </div>
          <Button variant="ghost" iconOnly onClick={onClose} aria-label={t('handoff.cancel')}>
            <X size={16} />
          </Button>
        </div>

        <div className={styles.body}>
          <div className={styles.section}>
            <span className={styles.label}>{t('handoff.targetAgent')}</span>
            <div
              className={styles.agentGrid}
              role="radiogroup"
              aria-label={t('handoff.targetAgent')}
            >
              {installed.map((cli) => (
                <button
                  key={cli.id}
                  type="button"
                  role="radio"
                  aria-checked={cli.id === targetCliId}
                  data-active={cli.id === targetCliId}
                  className={styles.agentChip}
                  onClick={() => selectAgent(cli)}
                >
                  <AgentIcon cliId={cli.id} size={15} />
                  <span>{cli.displayName}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={styles.row}>
            {targetCli?.capabilities.switchModel && (
              <label className={styles.section}>
                <span className={styles.label}>{t('handoff.model')}</span>
                <select
                  className={styles.select}
                  value={modelId ?? ''}
                  disabled={isLoadingModels}
                  onChange={(e) => setModelId(e.target.value || null)}
                >
                  <option value="">
                    {isLoadingModels ? t('handoff.loadingModels') : t('handoff.modelDefault')}
                  </option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {efforts.length > 0 && (
              <label className={styles.section}>
                <span className={styles.label}>{t('handoff.effort')}</span>
                <select
                  className={styles.select}
                  value={effectiveEffort ?? ''}
                  onChange={(e) => setEffortId(e.target.value || null)}
                >
                  {efforts.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {targetCli && targetCli.permissionModes.length > 0 && (
              <label className={styles.section}>
                <span className={styles.label}>{t('handoff.permission')}</span>
                <select
                  className={styles.select}
                  value={permissionMode ?? ''}
                  onChange={(e) => setPermissionMode(e.target.value || null)}
                >
                  {targetCli.permissionModes.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className={styles.section}>
            <span className={styles.label}>{t('handoff.context')}</span>
            <div className={styles.contextOptions}>
              <button
                type="button"
                className={styles.contextCard}
                data-active={contextMode === 'focused'}
                onClick={() => setContextMode('focused')}
              >
                <span className={styles.contextTitle}>{t('handoff.contextFocused')}</span>
                <span className={styles.contextDesc}>{t('handoff.contextFocusedDesc')}</span>
              </button>
              <button
                type="button"
                className={styles.contextCard}
                data-active={contextMode === 'full'}
                onClick={() => setContextMode('full')}
              >
                <span className={styles.contextTitle}>{t('handoff.contextFull')}</span>
                <span className={styles.contextDesc}>{t('handoff.contextFullDesc')}</span>
              </button>
            </div>
          </div>

          <label className={styles.section}>
            <span className={styles.label}>{t('handoff.note')}</span>
            <textarea
              className={styles.textarea}
              value={note}
              placeholder={t('handoff.notePlaceholder')}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>

        <div className={styles.foot}>
          <Button variant="ghost" onClick={onClose}>
            {t('handoff.cancel')}
          </Button>
          <Button
            variant="primary"
            disabled={submitting || !targetCli}
            onClick={() => void handleConfirm()}
          >
            {t('handoff.confirm')}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
