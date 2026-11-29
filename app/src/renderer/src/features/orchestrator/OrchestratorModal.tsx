import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Bookmark, Plus, Trash2, Workflow, X } from 'lucide-react';
import type { CliSummary, ModelInfo, OrchestratorRole } from '@luna/shared';
import { AgentIcon } from '../../components/AgentIcon/AgentIcon';
import { Button } from '../../components/Button/Button';
import { useOverlay } from '../../components/overlay/overlay';
import { useClis } from '../cli/use-clis';
import {
  ORCHESTRATOR_ROLE_PRESETS,
  useOrchestratorStore,
  type SavedOrchestratorProfile,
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

function permissiveModeFor(cli: CliSummary | undefined): string | null {
  if (!cli || cli.permissionModes.length === 0) return null;
  const fullSkip = [...cli.permissionModes].reverse().find((m) => m.skipsApproval);
  return fullSkip?.id ?? cli.permissionModes[0]?.id ?? null;
}

export function OrchestratorModal({ cwd, defaultMaestroCliId, onConfirm, onClose }: Props) {
  useOverlay();
  const { t } = useTranslation();
  const { data: clis } = useClis();
  const modelsByCli = useOrchestratorStore((s) => s.modelsByCli);
  const loadingModels = useOrchestratorStore((s) => s.loadingModels);
  const preloadModels = useOrchestratorStore((s) => s.preloadModels);
  const lastSetup = useOrchestratorStore((s) => s.lastSetup);
  const profiles = useOrchestratorStore((s) => s.profiles);
  const saveProfile = useOrchestratorStore((s) => s.saveProfile);
  const deleteProfile = useOrchestratorStore((s) => s.deleteProfile);

  const installed = useMemo(
    () => (clis ?? []).filter((c) => c.detection.status === 'installed'),
    [clis],
  );
  const fallbackCli = installed[0]?.id ?? defaultMaestroCliId;
  const pickCli = (preferred: string) =>
    installed.some((c) => c.id === preferred) ? preferred : fallbackCli;

  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [maestroCliId, setMaestroCliId] = useState(() =>
    pickCli(lastSetup?.maestroCliId ?? defaultMaestroCliId),
  );
  const [maestroModelId, setMaestroModelId] = useState<string | null>(
    lastSetup?.maestroModelId ?? null,
  );
  const [maestroEffortId, setMaestroEffortId] = useState<string | null>(
    lastSetup?.maestroEffortId ?? null,
  );
  const [maestroPermissionMode, setMaestroPermissionMode] = useState<string | null>(() => {
    const cli = installed.find(
      (c) => c.id === pickCli(lastSetup?.maestroCliId ?? defaultMaestroCliId),
    );
    return lastSetup?.maestroPermissionMode ?? permissiveModeFor(cli);
  });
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

  const currentSetup = (): SavedOrchestratorSetup => ({
    maestroCliId,
    maestroModelId,
    maestroEffortId,
    maestroPermissionMode,
    roles,
  });

  const applyProfile = (profile: SavedOrchestratorProfile) => {
    setActiveProfileId(profile.id);
    const nextMaestro = pickCli(profile.setup.maestroCliId);
    const nextMaestroCli = installed.find((c) => c.id === nextMaestro);
    setMaestroCliId(nextMaestro);
    setMaestroModelId(profile.setup.maestroModelId);
    setMaestroEffortId(profile.setup.maestroEffortId);
    setMaestroPermissionMode(
      profile.setup.maestroPermissionMode ?? permissiveModeFor(nextMaestroCli),
    );
    setRoles(
      profile.setup.roles.map((r) => {
        const cId = pickCli(r.cliId);
        const c = installed.find((x) => x.id === cId);
        return {
          ...r,
          cliId: cId,
          permissionMode: r.permissionMode ?? permissiveModeFor(c),
        };
      }),
    );
  };

  const commitSaveProfile = () => {
    const trimmed = profileName.trim();
    if (!trimmed) return;
    const saved = saveProfile(trimmed, currentSetup());
    setActiveProfileId(saved.id);
    setProfileName('');
    setSavingProfile(false);
  };

  const togglePreset = (presetId: string) => {
    setActiveProfileId(null);
    const exists = roles.some((r) => r.id === presetId);
    if (exists) {
      setRoles((prev) => prev.filter((r) => r.id !== presetId));
      return;
    }
    const preset = ORCHESTRATOR_ROLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const cliId = pickCli(preset.defaultCliId);
    const cli = installed.find((c) => c.id === cliId);
    setRoles((prev) => [
      ...prev,
      {
        id: preset.id,
        name: t(preset.labelKey),
        cliId,
        modelId: null,
        effortId: null,
        permissionMode: permissiveModeFor(cli),
        instructions: preset.instructions,
      },
    ]);
  };

  const addCustomRole = () => {
    setActiveProfileId(null);
    const id = `custom-${Date.now().toString(36).slice(-4)}`;
    const cli = installed.find((c) => c.id === fallbackCli);
    setRoles((prev) => [
      ...prev,
      {
        id,
        name: t('orchestrator.customRoleName', { index: prev.length + 1 }),
        cliId: fallbackCli,
        modelId: null,
        effortId: null,
        permissionMode: permissiveModeFor(cli),
        instructions: '',
      },
    ]);
  };

  const updateRole = (id: string, patch: Partial<OrchestratorRole>) => {
    setActiveProfileId(null);
    setRoles((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRole = (id: string) => {
    setActiveProfileId(null);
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
            <span className={styles.headIcon} aria-hidden="true">
              <Workflow size={16} strokeWidth={1.75} />
            </span>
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
            <div className={styles.sectionHead}>
              <h3 className={styles.sectionTitle}>{t('orchestrator.profilesSection')}</h3>
              {!savingProfile && (
                <Button variant="ghost" onClick={() => setSavingProfile(true)}>
                  <Bookmark size={13} strokeWidth={1.75} aria-hidden="true" />
                  {t('orchestrator.saveProfile')}
                </Button>
              )}
            </div>
            {savingProfile && (
              <div className={styles.saveBar}>
                <input
                  type="text"
                  className={styles.field}
                  value={profileName}
                  placeholder={t('orchestrator.profileNamePlaceholder')}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitSaveProfile();
                    if (e.key === 'Escape') setSavingProfile(false);
                  }}
                  onChange={(e) => setProfileName(e.target.value)}
                />
                <Button
                  variant="secondary"
                  disabled={!profileName.trim()}
                  onClick={commitSaveProfile}
                >
                  {t('orchestrator.save')}
                </Button>
                <Button variant="ghost" onClick={() => setSavingProfile(false)}>
                  {t('orchestrator.cancel')}
                </Button>
              </div>
            )}
            {profiles.length > 0 ? (
              <div className={styles.chips}>
                {profiles.map((p) => (
                  <div
                    key={p.id}
                    className={styles.profileChip}
                    data-on={activeProfileId === p.id || undefined}
                  >
                    <button
                      type="button"
                      className={styles.profileMain}
                      onClick={() => applyProfile(p)}
                    >
                      {p.name}
                    </button>
                    <button
                      type="button"
                      className={styles.profileDel}
                      aria-label={t('orchestrator.deleteProfile', { name: p.name })}
                      onClick={() => {
                        if (activeProfileId === p.id) setActiveProfileId(null);
                        deleteProfile(p.id);
                      }}
                    >
                      <X size={12} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              !savingProfile && <p className={styles.hint}>{t('orchestrator.noProfiles')}</p>
            )}
          </section>

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>{t('orchestrator.maestroSection')}</h3>
            <div className={styles.maestroGrid}>
              <div className={styles.cliField}>
                <AgentIcon cliId={maestroCliId} size={14} />
                <select
                  className={styles.select}
                  aria-label={t('orchestrator.maestro')}
                  value={maestroCliId}
                  onChange={(e) => {
                    const nextCli = installed.find((c) => c.id === e.target.value);
                    setActiveProfileId(null);
                    setMaestroCliId(e.target.value);
                    setMaestroModelId(null);
                    setMaestroEffortId(null);
                    setMaestroPermissionMode(permissiveModeFor(nextCli));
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
                  setActiveProfileId(null);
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
              <select
                className={styles.select}
                aria-label={t('orchestrator.roleEffort')}
                disabled={maestroEfforts.length === 0}
                value={maestroEffortId ?? ''}
                onChange={(e) => {
                  setActiveProfileId(null);
                  setMaestroEffortId(e.target.value || null);
                }}
              >
                <option value="">{t('orchestrator.defaultEffort')}</option>
                {maestroEfforts.map((ef) => (
                  <option key={ef.id} value={ef.id}>
                    {ef.label}
                  </option>
                ))}
              </select>
              <select
                className={styles.select}
                aria-label={t('session.mode')}
                disabled={!maestroCli || maestroCli.permissionModes.length === 0}
                value={maestroPermissionMode ?? ''}
                onChange={(e) => {
                  setActiveProfileId(null);
                  setMaestroPermissionMode(e.target.value || null);
                }}
              >
                {(maestroCli?.permissionModes ?? []).map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    {pm.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h3 className={styles.sectionTitle}>{t('orchestrator.rolesSection')}</h3>
              <Button variant="ghost" onClick={addCustomRole}>
                <Plus size={13} strokeWidth={2} aria-hidden="true" />
                {t('orchestrator.customRole')}
              </Button>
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
                      <div className={styles.roleGrid}>
                        <input
                          type="text"
                          className={styles.field}
                          value={role.name}
                          aria-label={t('orchestrator.roleName')}
                          onChange={(e) => updateRole(role.id, { name: e.target.value })}
                        />
                        <select
                          className={styles.select}
                          aria-label={t('orchestrator.roleCli')}
                          value={role.cliId}
                          onChange={(e) => {
                            const nextCli = installed.find((c) => c.id === e.target.value);
                            updateRole(role.id, {
                              cliId: e.target.value,
                              modelId: null,
                              effortId: null,
                              permissionMode: permissiveModeFor(nextCli),
                            });
                          }}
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
                        <select
                          className={styles.select}
                          aria-label={t('orchestrator.roleEffort')}
                          disabled={efforts.length === 0}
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
                        <select
                          className={styles.select}
                          aria-label={t('session.mode')}
                          disabled={!cli || cli.permissionModes.length === 0}
                          value={role.permissionMode ?? permissiveModeFor(cli) ?? ''}
                          onChange={(e) =>
                            updateRole(role.id, { permissionMode: e.target.value || null })
                          }
                        >
                          {(cli?.permissionModes ?? []).map((pm) => (
                            <option key={pm.id} value={pm.id}>
                              {pm.label}
                            </option>
                          ))}
                        </select>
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
              onClick={() => onConfirm(currentSetup())}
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
