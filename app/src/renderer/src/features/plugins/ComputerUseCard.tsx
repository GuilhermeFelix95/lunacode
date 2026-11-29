import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ComputerLevel, ComputerSettings } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { Switch } from '../../components/Switch/Switch';
import { luna } from '../../ipc/luna';
import styles from './Plugins.module.css';

const LEVELS: ComputerLevel[] = ['open', 'balanced', 'strict'];
const KEY = ['computer-settings'];

/** The built-in Computer Use plugin: on/off (never uninstalled), safety level and first-run notice. */
export function ComputerUseCard() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { data } = useQuery({ queryKey: KEY, queryFn: () => luna.computer.get() });

  async function change(patch: Partial<ComputerSettings>): Promise<void> {
    client.setQueryData(KEY, await luna.computer.set(patch));
  }

  if (!data) return null;
  return (
    <div className={styles.item}>
      <div className={styles.plugin}>
        <div className={styles.text}>
          <span className={styles.name}>{t('computer.name')}</span>
          <span className={styles.hint}>{t('computer.description')}</span>
        </div>
        <Switch
          checked={data.enabled}
          label={t('computer.toggle')}
          onChange={(enabled) => void change({ enabled })}
        />
      </div>
      {data.enabled && (
        <div className={styles.plugin}>
          <div className={styles.text}>
            <span className={styles.name}>{t('computer.level')}</span>
            <span className={styles.hint}>{t(`computer.levels.${data.level}Hint`)}</span>
          </div>
          <div className={styles.seg} role="radiogroup" aria-label={t('computer.level')}>
            {LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={data.level === level}
                onClick={() => void change({ level })}
              >
                {t(`computer.levels.${level}`)}
              </button>
            ))}
          </div>
        </div>
      )}
      {data.enabled && !data.noticeSeen && (
        <div className={`${styles.note} ${styles.notice}`} role="status">
          <span>{t('computer.notice')}</span>
          <Button onClick={() => void change({ noticeSeen: true })}>{t('computer.gotIt')}</Button>
        </div>
      )}
    </div>
  );
}
