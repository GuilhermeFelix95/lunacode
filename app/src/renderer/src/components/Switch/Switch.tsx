import styles from './Switch.module.css';

interface SwitchProps {
  checked: boolean;
  onChange(next: boolean): void;
  /** Names the switch for screen readers; there is no visible text inside it. */
  label: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={styles.switch}
      onClick={() => onChange(!checked)}
    />
  );
}
