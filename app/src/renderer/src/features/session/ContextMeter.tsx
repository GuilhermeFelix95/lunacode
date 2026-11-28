import { useTranslation } from 'react-i18next';
import styles from './ContextMeter.module.css';

/** Context window use as reported by the CLI: percent and bar, tokens in the tooltip. */
export function ContextMeter({ used, max }: { used: number; max: number }) {
  const { t, i18n } = useTranslation();
  const ratio = Math.min(used / max, 1);
  const percent = Math.round(ratio * 100);
  const level = ratio >= 0.95 ? 'danger' : ratio >= 0.8 ? 'warn' : 'ok';
  const fmt = new Intl.NumberFormat(i18n.language);
  return (
    <span
      className={styles.meter}
      data-level={level}
      title={t('context.tooltip', { used: fmt.format(used), max: fmt.format(max), percent })}
    >
      <span>{t('context.label', { percent })}</span>
      <span className={styles.bar} aria-hidden="true">
        <span className={styles.fill} style={{ width: `${percent}%` }} />
      </span>
    </span>
  );
}
