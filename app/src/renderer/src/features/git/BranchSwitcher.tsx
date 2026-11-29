import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GitBranch } from 'lucide-react';
import { Menu } from '../../components/Menu/Menu';
import { luna } from '../../ipc/luna';
import { useGitBranches, useGitStatus, useRefreshGit } from './use-git';
import styles from './BranchSwitcher.module.css';

/** Status bar button that switches the branch of the session folder. Hidden outside a git repo. */
export function BranchSwitcher({ root }: { root: string }) {
  const { t } = useTranslation();
  const refresh = useRefreshGit();
  const status = useGitStatus(root).data;
  const ready = status?.state === 'ok' && status.head !== null;
  const branches = useGitBranches(root, ready);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!ready) return null;

  const current = status.branch ?? t('git.detachedShort');

  const switchTo = (name: string): void => {
    setError(null);
    void (async () => {
      try {
        const r = await luna.git.switchBranch(root, name);
        if (!r.ok)
          setError(
            r.reason === 'would-overwrite'
              ? t('git.wouldOverwrite', { count: r.files.length, files: r.files.join(', ') })
              : r.message || t('git.actionFailed'),
          );
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
      await refresh();
    })();
  };

  return (
    <span className={styles.wrap}>
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        title={t('git.switchBranch')}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => setOpen((o) => !o)}
      >
        <GitBranch size={12} strokeWidth={2} aria-hidden="true" />
        <span>{current}</span>
      </button>
      {error && (
        <span className={styles.error} role="alert" title={error} onClick={() => setError(null)}>
          {error}
        </span>
      )}
      {open && (
        <div className={styles.popup}>
          <Menu
            label={t('git.switchBranch')}
            searchPlaceholder={t('git.searchBranch')}
            onClose={() => setOpen(false)}
            entries={(branches.data ?? []).map((b) => ({
              id: b.name,
              label: b.name,
              selected: b.current,
              onSelect: () => {
                if (!b.current) switchTo(b.name);
              },
            }))}
          />
        </div>
      )}
    </span>
  );
}
