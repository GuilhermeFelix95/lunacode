import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronRight, File as FileIcon } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { luna } from '../../ipc/luna';
import styles from './FileTree.module.css';

/** More rows than this are not drawn; the footer says how many were left out. */
export const MAX_ROWS = 2000;
const REFRESH_MS = 4000;

interface TreeProps {
  root: string;
  activePath: string | null;
  onOpen(path: string): void;
}

export function FileTree(props: TreeProps) {
  return <Folder {...props} dir="." depth={0} />;
}

function Folder({
  root,
  dir,
  depth,
  activePath,
  onOpen,
}: TreeProps & { dir: string; depth: number }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['fs', root, dir],
    queryFn: () => luna.fs.list(root, dir),
    refetchInterval: REFRESH_MS,
  });
  const [open, setOpen] = useState<Record<string, boolean>>({});

  if (query.isPending) {
    return (
      <div className={styles.skeleton} aria-busy="true" aria-label={t('explorer.loading')}>
        {[70, 55, 80, 45, 65, 50].map((w, i) => (
          <span key={i} style={{ width: `${w}%` }} />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className={styles.error} role="alert" style={{ paddingLeft: 8 + depth * 14 }}>
        <span>
          <b>{t('explorer.readFailed')}</b> {t('explorer.readFailedHint')}
        </span>
        <Button onClick={() => void query.refetch()}>{t('explorer.tryAgain')}</Button>
      </div>
    );
  }
  const entries = query.data;
  if (entries.length === 0) {
    return depth === 0 ? (
      <div className={styles.empty}>
        <b>{t('explorer.emptyTitle')}</b>
        {t('explorer.empty')}
      </div>
    ) : null;
  }
  const shown = entries.slice(0, MAX_ROWS);
  const child = (name: string): string => (dir === '.' ? name : `${dir}/${name}`);

  return (
    <>
      <ul className={styles.list} role={depth === 0 ? 'tree' : 'group'}>
        {shown.map((e) => {
          const path = child(e.name);
          const pad = { paddingLeft: 8 + depth * 14 };
          if (e.kind === 'file') {
            return (
              <li key={e.name} role="none">
                <button
                  type="button"
                  role="treeitem"
                  aria-selected={activePath === path}
                  className={styles.row}
                  data-muted={e.muted || undefined}
                  style={pad}
                  title={path}
                  onClick={() => onOpen(path)}
                >
                  <FileIcon size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span className={styles.name}>{e.name}</span>
                </button>
              </li>
            );
          }
          const expanded = open[e.name] === true;
          return (
            <li key={e.name} role="none">
              <button
                type="button"
                role="treeitem"
                aria-expanded={expanded}
                className={styles.row}
                data-muted={e.muted || undefined}
                style={pad}
                title={path}
                onClick={() => setOpen((o) => ({ ...o, [e.name]: !expanded }))}
              >
                <ChevronRight
                  className={styles.chevron}
                  size={14}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className={styles.name}>{e.name}</span>
              </button>
              {expanded && (
                <Folder
                  root={root}
                  dir={path}
                  depth={depth + 1}
                  activePath={activePath}
                  onOpen={onOpen}
                />
              )}
            </li>
          );
        })}
      </ul>
      {entries.length > MAX_ROWS && (
        <p className={styles.more}>
          {t('explorer.showing', { shown: MAX_ROWS, total: entries.length })}
        </p>
      )}
    </>
  );
}
