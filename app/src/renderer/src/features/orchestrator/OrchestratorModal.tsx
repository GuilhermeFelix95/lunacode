import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, Workflow, X } from 'lucide-react';
import type { CliSummary, ModelInfo, OrchestratorRole } from '@luna/shared';
import { AgentIcon } from '../../components/AgentIcon/AgentIcon';
import { Button } from '../../components/Button/Button';
import { useOverlay } from '../../components/overlay/overlay';
import { useClis } from '../cli/use-clis';
import {
  ORCHESTRATOR_ROLE_PRESETS,
  useOrchestratorStore,
  type SavedOrchestratorSetup,
} from './orchestrator.store';
import styles from './OrchestratorModal.module.css';

interface Props {
  cwd: string;
  defaultMaestroCliId: string;
  onConfirm(setup: SavedOrchestratorSetup): void;
  onClose(): void;
}

function effortsFor(cli: CliSummary | undefined, models: ModelInfo[], modelId: string | null) {
  if (!cli || cli.effortLevels.length === 0) return [];
  const model = modelId ? models.find((m) => m.id === modelId) : undefined;
  if (model?.supportedEfforts) {
    return cli.effortLevels.filter((e) => model.supportedEfforts?.includes(e.id));
  }
  return cli.effortLevels;
}

export function OrchestratorModal({ cwd, defaultMaestroCliId, onConfirm, onClose }: Props) {
  useOverlay();
  const { t } = useTranslation();
  const { data: clis } = useClis();
  const modelsByCli = useOrchestratorStore((s) => s.modelsByCli);
  const loadingModels = useOrchestratorStore((s) => s.loadingModels);
  const preloadModels = useOrchestratorStore((s) => s.preloadModels);
  const lastSetup = useOrchestratorStore((s) => s.lastSetup);

  const installed = useMemo(
    () => (clis ?? []).filter((c) => c.detection.status === 'installed'),
    [clis],
  );
  const fallbackCli = installed[0]?.id ?? defaultMaestroCliId;
  const pickCli = (preferred: string) =>
    installed.some((c) => c.id === preferred) ? preferred : fallbackCli;

  const [maestroCliId, setMaestroCliId] = useState(() =>
    pickCli(lastSetup?.maestroCliId ?? defaultMaestroCliId),
  );
  const [maestroModelId, setMaestroModelId] = useState<string | null>(
    lastSetup?.maestroModelId ?? null,
  );
  const [maestroEffortId, setMaestroEffortId] = useState<string | null>(
    lastSetup?.maestroEffortId ?? null,
  );
  const [roles, setRoles] = useState<OrchestratorRole[]>(() => lastSetup?.roles ?? []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const needed = new Set([maestroCliId, ...roles.map((r) => r.cliId)]);
    for (const cliId of needed) {
      if (cliId && modelsByCli[cliId] === undefined) void preloadModels(cliId, cwd);
    }
  }, [cwd, maestroCliId, modelsByCli, preloadModels, roles]);

  const maestroCli = installed.find((c) => c.id === maestroCliId);
  const maestroModels = modelsByCli[maestroCliId] ?? [];
  const maestroEfforts = effortsFor(maestroCli, maestroModels, maestroModelId);

  const togglePreset = (presetId: string) => {
    const exists = roles.some((r) => r.id === presetId);
    if (exists) {
      setRoles((prev) => prev.filter((r) => r.id !== presetId));
      return;
    }
    const preset = ORCHESTRATOR_ROLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setRoles((prev) => [
      ...prev,
      {
        id: preset.id,
        name: t(preset.labelKey),
        cliId: pickCli(preset.defaultCliId),
        modelId: null,
        effortId: null,
        instructions: preset.instructions,
      },
    ]);
  };

  const addCustomRole = () => {
    const id = `custom-${Date.now().toString(36).slice(-4)}`;
    setRoles((prev) => [
      ...prev,
      {
        id,
        name: t('orchestrator.customRoleName', { index: prev.length + 1 }),
        cliId: fallbackCli,
        modelId: null,
        effortId: null,
        instructions: '',
      },
    ]);
  };

  const updateRole = (id: string, patch: Partial<OrchestratorRole>) => {
    setRoles((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRole = (id: string) => {
    setRoles((prev) => prev.filter((r) => r.id !== id));
  };

  return createPortal(
    <div
      className={styles.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="orch-title">
        <header className={styles.head}>
          <div className={styles.titleRow}>
            <Workflow size={18} strokeWidth={1.8} aria-hidden="true" />
            <div>
              <h2 id="orch-title" className={styles.title}>
                {t('orchestrator.title')}
              </h2>
              <p className={styles.subtitle}>{t('orchestrator.subtitle')}</p>
            </div>
          </div>
          <Button iconOnly variant="ghost" aria-label={t('settings.close')} onClick={onClose}>
            <X size={15} strokeWidth={2} aria-hidden="true" />
          </Button>
        </header>

        <div className={styles.body}>
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>{t('orchestrator.maestroSection')}</h3>
            <div className={styles.row}>
              <div className={styles.cliBadge}>
                <AgentIcon cliId={maestroCliId} size={15} />
                <select
                  className={styles.select}
                  aria-label={t('orchestrator.maestro')}
                  value={maestroCliId}
                  onChange={(e) => {
                    setMaestroCliId(e.target.value);
                    setMaestroModelId(null);
                    setMaestroEffortId(null);
                  }}
                >
                  {installed.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <select
                className={styles.select}
                aria-label={t('orchestrator.roleModel')}
                value={maestroModelId ?? ''}
                onChange={(e) => {
                  setMaestroModelId(e.target.value || null);
                  setMaestroEffortId(null);
                }}
              >
                <option value="">
                  {loadingModels[maestroCliId]
                    ? t('status.loading')
                    : t('orchestrator.defaultModel')}
                </option>
                {maestroModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              {maestroEfforts.length > 0 && (
                <select
                  className={styles.select}
                  aria-label={t('orchestrator.roleEffort')}
                  value={maestroEffortId ?? ''}
                  onChange={(e) => setMaestroEffortId(e.target.value || null)}
                >
                  <option value="">{t('orchestrator.defaultEffort')}</option>
                  {maestroEfforts.map((ef) => (
                    <option key={ef.id} value={ef.id}>
                      {ef.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </section>

          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h3 className={styles.sectionTitle}>{t('orchestrator.rolesSection')}</h3>
              <button type="button" className={styles.addBtn} onClick={addCustomRole}>
                <Plus size={12} strokeWidth={2} aria-hidden="true" />
                {t('orchestrator.customRole')}
              </button>
            </div>
            <div className={styles.chips}>
              {ORCHESTRATOR_ROLE_PRESETS.map((preset) => {
                const active = roles.some((r) => r.id === preset.id);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={styles.chip}
                    data-on={active || undefined}
                    onClick={() => togglePreset(preset.id)}
                  >
                    {t(preset.labelKey)}
                  </button>
                );
              })}
            </div>

            {roles.length > 0 ? (
              <div className={styles.roles}>
                {roles.map((role) => {
                  const cli = installed.find((c) => c.id === role.cliId);
                  const models = modelsByCli[role.cliId] ?? [];
                  const efforts = effortsFor(cli, models, role.modelId);
                  return (
                    <div key={role.id} className={styles.roleCard}>
                      <div className={styles.row}>
                        <input
                          type="text"
                          className={styles.nameInput}
                          value={role.name}
                          aria-label={t('orchestrator.roleName')}
                          onChange={(e) => updateRole(role.id, { name: e.target.value })}
                        />
                        <select
                          className={styles.select}
                          aria-label={t('orchestrator.roleCli')}
                          value={role.cliId}
                          onChange={(e) =>
                            updateRole(role.id, {
                              cliId: e.target.value,
                              modelId: null,
                              effortId: null,
                            })
                          }
                        >
                          {installed.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.displayName}
                            </option>
                          ))}
                        </select>
                        <select
                          className={styles.select}
                          aria-label={t('orchestrator.roleModel')}
                          value={role.modelId ?? ''}
                          onChange={(e) =>
                            updateRole(role.id, {
                              modelId: e.target.value || null,
                              effortId: null,
                            })
                          }
                        >
                          <option value="">
                            {loadingModels[role.cliId]
                              ? t('status.loading')
                              : t('orchestrator.defaultModel')}
                          </option>
                          {models.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                        {efforts.length > 0 && (
                          <select
                            className={styles.select}
                            aria-label={t('orchestrator.roleEffort')}
                            value={role.effortId ?? ''}
                            onChange={(e) =>
                              updateRole(role.id, { effortId: e.target.value || null })
                            }
                          >
                            <option value="">{t('orchestrator.defaultEffort')}</option>
                            {efforts.map((ef) => (
                              <option key={ef.id} value={ef.id}>
                                {ef.label}
                              </option>
                            ))}
                          </select>
                        )}
                        <Button
                          iconOnly
                          variant="ghost"
                          aria-label={t('orchestrator.removeRole')}
                          onClick={() => removeRole(role.id)}
                        >
                          <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                        </Button>
                      </div>
                      <input
                        type="text"
                        className={styles.focusInput}
                        value={role.instructions ?? ''}
                        placeholder={t('orchestrator.instructionsPlaceholder')}
                        onChange={(e) => updateRole(role.id, { instructions: e.target.value })}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className={styles.hint}>{t('orchestrator.optionalHint')}</p>
            )}
          </section>
        </div>

        <footer className={styles.foot}>
          <span className={styles.footNote}>{t('orchestrator.chatNote')}</span>
          <div className={styles.footActs}>
            <Button variant="ghost" onClick={onClose}>
              {t('orchestrator.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={!maestroCliId}
              onClick={() =>
                onConfirm({
                  maestroCliId,
                  maestroModelId,
                  maestroEffortId,
                  roles,
                })
              }
            >
              {t('orchestrator.startSession')}
            </Button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
