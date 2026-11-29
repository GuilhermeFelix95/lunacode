import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useOverlay } from '../overlay/overlay';
import styles from './ChoiceDialog.module.css';

export interface ChoiceOption {
  id: string;
  icon: ReactNode;
  label: string;
  description?: string;
  /** Status pill on the right. */
  badge?: { text: string; tone: 'ok' | 'warn' };
  disabled?: boolean;
  onSelect(): void;
}

interface ChoiceDialogProps {
  title: string;
  subtitle: ReactNode;
  options: ChoiceOption[];
  onClose(): void;
}

const ENABLED = 'button[data-option]:not(:disabled)';

/** Modal with large option cards. Digits 1-9 pick, arrows move the focus, Escape closes. */
export function ChoiceDialog({ title, subtitle, options, onClose }: ChoiceDialogProps) {
  const { t } = useTranslation();
  useOverlay();
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(ENABLED)?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') return onClose();
      if (/^[1-9]$/.test(e.key)) {
        const option = latest.current[Number(e.key) - 1];
        if (option && !option.disabled) {
          option.onSelect();
          onClose();
        }
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const items = [...(ref.current?.querySelectorAll<HTMLElement>(ENABLED) ?? [])];
      if (items.length === 0) return;
      e.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLElement);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={ref} className={styles.dialog} role="dialog" aria-modal="true" aria-label={title}>
        <header className={styles.head}>
          <div>
            <h2 className={styles.title}>{title}</h2>
            <p className={styles.subtitle}>{subtitle}</p>
          </div>
          <button
            type="button"
            className={styles.close}
            aria-label={t('dialog.close')}
            onClick={onClose}
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.options} role="menu" aria-label={title}>
          {options.map((option, index) => (
            <button
              key={option.id}
              type="button"
              role="menuitem"
              data-option
              className={styles.option}
              disabled={option.disabled}
              onClick={() => {
                option.onSelect();
                onClose();
              }}
            >
              <span className={styles.icon}>{option.icon}</span>
              <span className={styles.text}>
                <b>{option.label}</b>
                {option.description && <small>{option.description}</small>}
              </span>
              {option.badge && (
                <span className={styles.badge} data-tone={option.badge.tone}>
                  {option.badge.text}
                </span>
              )}
              {index < 9 && <kbd className={styles.key}>{index + 1}</kbd>}
            </button>
          ))}
        </div>
        <footer className={styles.foot}>
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> {t('dialog.navigate')}
          </span>
          <span>
            <kbd>Enter</kbd> {t('dialog.select')}
          </span>
          <span>
            <kbd>Esc</kbd> {t('dialog.closeKey')}
          </span>
        </footer>
      </div>
    </div>
  );
}
