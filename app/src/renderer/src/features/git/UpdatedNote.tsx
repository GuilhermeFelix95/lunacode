import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitChange } from '@luna/shared';
import { Button } from '../../components/Button/Button';
import { changesDiffer, newFileCount } from './changes-diff';
import styles from './Git.module.css';

/** Says so when the list changed while it was on screen (the CLI wrote files). */
export function UpdatedNote({ changes }: { changes: readonly GitChange[] }) {
  const { t } = useTranslation();
  const previous = useRef<readonly GitChange[] | null>(null);
  const [added, setAdded] = useState<number | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = changes;
    if (before && changesDiffer(before, changes)) {
      setAdded((n) => (n ?? 0) + newFileCount(before, changes));
    }
  }, [changes]);

  if (added === null) return null;
  return (
    <div className={styles.note} role="status">
      <span>
        {t('git.updatedNow')}
        {added > 0 && ` ${t('git.newChanges', { count: added })}`}
      </span>
      <div className={styles.row}>
        <Button onClick={() => setAdded(null)}>{t('git.dismiss')}</Button>
      </div>
    </div>
  );
}
