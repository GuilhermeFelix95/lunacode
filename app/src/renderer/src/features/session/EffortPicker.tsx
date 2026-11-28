import { useState } from 'react';
import type { EffortInfo } from '@luna/shared';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Gauge } from 'lucide-react';
import { Menu } from '../../components/Menu/Menu';
import styles from './ModePicker.module.css';

interface EffortPickerProps {
  levels: readonly EffortInfo[];
  /** Null while the CLI's own default applies. */
  value: string | null;
  onChange(effortId: string): void;
}

/** Reasoning effort button with a popup list; applies from the next message. */
export function EffortPicker({ levels, value, onChange }: EffortPickerProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const current = levels.find((l) => l.id === value);

  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => setOpen((o) => !o)}
      >
        <Gauge size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>
          {t('session.effort')}: {current?.label ?? t('session.effortDefault')}
        </span>
        <ChevronDown size={12} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div className={styles.popup}>
          <Menu
            label={t('session.effort')}
            onClose={() => setOpen(false)}
            entries={levels.map((l) => ({
              id: l.id,
              label: l.label,
              selected: l.id === value,
              onSelect: () => onChange(l.id),
            }))}
          />
        </div>
      )}
    </div>
  );
}
