import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import styles from './FindBar.module.css';

export function FindBar({
  query,
  matchCount,
  activeIndex,
  onQueryChange,
  onStep,
  onClose,
}: {
  query: string;
  matchCount: number;
  activeIndex: number;
  onQueryChange(value: string): void;
  onStep(delta: 1 | -1): void;
  onClose(): void;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  return (
    <div className={styles.bar} role="search" aria-label={t('session.find.label')}>
      <input
        ref={inputRef}
        type="search"
        className={styles.input}
        value={query}
        placeholder={t('session.find.placeholder')}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'Enter') {
            e.preventDefault();
            onStep(e.shiftKey ? -1 : 1);
          }
        }}
      />
      {query && (
        <span className={styles.count}>
          {matchCount > 0 ? `${activeIndex + 1}/${matchCount}` : t('session.find.empty')}
        </span>
      )}
      <Button
        variant="ghost"
        iconOnly
        disabled={matchCount === 0}
        aria-label={t('session.find.prev')}
        onClick={() => onStep(-1)}
      >
        <ChevronUp size={15} />
      </Button>
      <Button
        variant="ghost"
        iconOnly
        disabled={matchCount === 0}
        aria-label={t('session.find.next')}
        onClick={() => onStep(1)}
      >
        <ChevronDown size={15} />
      </Button>
      <Button variant="ghost" iconOnly aria-label={t('session.find.close')} onClick={onClose}>
        <X size={15} />
      </Button>
    </div>
  );
}
