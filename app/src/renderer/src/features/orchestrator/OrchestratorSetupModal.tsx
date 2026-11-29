import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, Workflow, X } from 'lucide-react';
import type { ModelInfo, OrchestratorRole, OrchestratorSessionConfig } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { useOverlay } from '../../components/overlay/overlay';
import { luna } from '../../ipc/luna';
import { useClis } from '../cli/use-clis';
import { ROLE_PRESETS, type RolePreset } from './orchestrator.store';
import styles from './OrchestratorSetupModal.module.css';

interface Props {
  cwd: string;
  initialConfig: OrchestratorSessionConfig;
  /** Shown when creating a new orchestrator session from "Add project". */
  showMaestroPicker?: boolean;
  initialMaestroCliId?: string;
  onConfirm(config: OrchestratorSessionConfig, maestroCliId?: string): void;
  onClose(): void;
}

export function OrchestratorSetupModal({
  cwd,
  initialConfig,
  showMaestroPicker = false,
  initialMaestroCliId,
  onConfirm,
  onClose,
}: Props) {
  useOverlay();
  const { t } = useTranslation();
  const { data: clis } = useClis();
  const installedClis = useMemo(
    () => (clis ?? []).filter((c) => c.detection.status === 'installed'),
    [clis],
  );
  const [maestroCliId, setMaestroCliId] = useState(
    initialMaestroCliId ?? installedClis[0]?.id ?? 'claude-code',
  );
  const [enabled, setEnabled] = useState(initialConfig.enabled);
  const [roles, setRoles] = useState<OrchestratorRole[]>(() =>
    initialConfig.roles.length > 0
      ? initialConfig.roles
      : defaultRoles(installedClis.map((c) => c.id)),
  );
  const [modelsByCli, setModelsByCli] = useState<Record<string, ModelInfo[]>>({});

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const needed = new Set(roles.map((r) => r.cliId));
    for (const cliId of needed) {
      if (modelsByCli[cliId] !== undefined) continue;
      void luna.session
        .listModelsFor(cliId, cwd)
        .then((list) => setModelsByCli((prev) => ({ ...prev, [cliId]: list })))
        .catch(() => setModelsByCli((prev) => ({ ...prev, [cliId]: [] })));
    }
  }, [cwd, modelsByCli, roles]);

  const addPreset = (preset: RolePreset) => {
    const cliId = installedClis.some((c) => c.id === preset.defaultCliId)
      ? preset.defaultCliId
      : (installedClis[0]?.id ?? preset.defaultCliId);
    const baseId = preset.id;
    const uniqueId = roles.some((r) => r.id === baseId)
      ? `${baseId}-${roles.filter((r) => r.id.startsWith(baseId)).length + 1}`
      : baseId;
    setRoles((prev) => [
      ...prev,
      {
        id: uniqueId,
        name: t(preset.labelKey),
        cliId,
        modelId: null,
        instructions: preset.instructions,
      },
    ]);
  };

  const addCustomRole = () => {
    const id = `role-${roles.length + 1}`;
    setRoles((prev) => [
      ...prev,
      {
        id,
        name: t('orchestrator.customRoleName', { index: prev.length + 1 }),
        cliId: installedClis[0]?.id ?? 'claude-code',
        modelId: null,
        instructions: '',
      },
    ]);
  };

  const updateRole = (index: number, patch: Partial<OrchestratorRole>) => {
    setRoles((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const removeRole = (index: number) => {
    setRoles((prev) => prev.filter((_, i) => i !== index));
  };

  return (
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
          {showMaestroPicker ? (
            <label className={styles.fieldRow}>
              <span className={styles.label}>{t('orchestrator.maestro')}</span>
              <select
                className={styles.select}
                value={maestroCliId}
                onChange={(e) => setMaestroCliId(e.target.value)}
              >
                {installedClis.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.displayName}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className={styles.toggleRow}>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              <span>{t('orchestrator.enableToggle')}</span>
            </label>
          )}

          <div className={styles.presets}>
            <span className={styles.presetsLabel}>{t('orchestrator.addPreset')}</span>
            <div className={styles.presetChips}>
              {ROLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={styles.presetChip}
                  onClick={() => addPreset(preset)}
                >
                  <Plus size={12} strokeWidth={2} aria-hidden="true" />
                  {t(preset.labelKey)}
                </button>
              ))}
              <button type="button" className={styles.presetChip} onClick={addCustomRole}>
                <Plus size={12} strokeWidth={2} aria-hidden="true" />
                {t('orchestrator.customRole')}
              </button>
            </div>
          </div>

          <div className={styles.roles}>
            {roles.map((role, idx) => {
              const models = modelsByCli[role.cliId] ?? [];
              return (
                <div key={role.id} className={styles.roleCard}>
                  <div className={styles.roleTop}>
                    <input
                      type="text"
                      className={styles.nameInput}
                      value={role.name}
                      aria-label={t('orchestrator.roleName')}
                      onChange={(e) => updateRole(idx, { name: e.target.value })}
                    />
                    <select
                      className={styles.select}
                      aria-label={t('orchestrator.roleCli')}
                      value={role.cliId}
                      onChange={(e) => updateRole(idx, { cliId: e.target.value, modelId: null })}
                    >
                      {installedClis.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.displayName}
                        </option>
                      ))}
                    </select>
                    <select
                      className={styles.select}
                      aria-label={t('orchestrator.roleModel')}
                      value={role.modelId ?? ''}
                      onChange={(e) => updateRole(idx, { modelId: e.target.value || null })}
                    >
                      <option value="">{t('orchestrator.defaultModel')}</option>
                      {models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <Button
                      iconOnly
                      variant="ghost"
                      aria-label={t('orchestrator.removeRole')}
                      onClick={() => removeRole(idx)}
                    >
                      <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  </div>
                  <input
                    type="text"
                    className={styles.focusInput}
                    value={role.instructions ?? ''}
                    placeholder={t('orchestrator.instructionsPlaceholder')}
                    onChange={(e) => updateRole(idx, { instructions: e.target.value })}
                  />
                </div>
              );
            })}
            {roles.length === 0 && <p className={styles.empty}>{t('orchestrator.noRoles')}</p>}
          </div>
        </div>

        <footer className={styles.foot}>
          <Button variant="ghost" onClick={onClose}>
            {t('orchestrator.cancel')}
          </Button>
          <Button
            variant="primary"
            disabled={(showMaestroPicker || enabled) && roles.length === 0}
            onClick={() =>
              onConfirm(
                { enabled: showMaestroPicker ? true : enabled, roles },
                showMaestroPicker ? maestroCliId : undefined,
              )
            }
          >
            {showMaestroPicker ? t('orchestrator.startSession') : t('orchestrator.save')}
          </Button>
        </footer>
      </div>
    </div>
  );
}

function defaultRoles(installedIds: string[]): OrchestratorRole[] {
  const pick = (preferred: string): string =>
    installedIds.includes(preferred) ? preferred : (installedIds[0] ?? preferred);
  return [
    {
      id: 'planner',
      name: 'Planejamento',
      cliId: pick('antigravity'),
      modelId: null,
      instructions: 'Analyze requirements and produce an actionable step-by-step plan.',
    },
    {
      id: 'executor',
      name: 'Execução',
      cliId: pick('claude-code'),
      modelId: null,
      instructions: 'Implement the planned changes cleanly in the repository.',
    },
    {
      id: 'reviewer',
      name: 'Review / Bugfix',
      cliId: pick('codex'),
      modelId: null,
      instructions: 'Review the implementation, catch bugs or edge cases, and fix them.',
    },
  ];
}
