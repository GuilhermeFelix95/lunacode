import { useState } from 'react';
import type { PermissionModeInfo } from '@luna/shared';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Shield, ShieldAlert } from 'lucide-react';
import { Menu } from '../../components/Menu/Menu';
import { modeDescription, modeLabel } from './cli-text';
import styles from './ModePicker.module.css';

interface ModePickerProps {
  modes: readonly PermissionModeInfo[];
  value: string | null;
  disabled?: boolean;
  onChange(modeId: string): void;
}

/** Permission mode button with a popup list. Modes that skip approval are marked in warning color. */
export function ModePicker({ modes, value, disabled, onChange }: ModePickerProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const current = modes.find((m) => m.id === value);
  if (!modes.length) return null;
  const Icon = current?.skipsApproval ? ShieldAlert : Shield;

  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className={styles.trigger}
        disabled={disabled}
        data-warn={current?.skipsApproval || undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        title={current && modeDescription(t, current)}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>{(current && modeLabel(t, current)) ?? t('session.configuredMode')}</span>
        <ChevronDown size={12} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div className={styles.popup}>
          <Menu
            label={t('session.mode')}
            onClose={() => setOpen(false)}
            entries={modes.map((m) => ({
              id: m.id,
              label: modeLabel(t, m),
              ...(m.description && { description: modeDescription(t, m) }),
              ...(m.skipsApproval && { hint: t('session.skipsApproval') }),
              selected: m.id === current?.id,
              onSelect: () => onChange(m.id),
            }))}
          />
        </div>
      )}
    </div>
  );
}
