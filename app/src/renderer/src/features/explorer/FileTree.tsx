import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronRight, File as FileIcon } from 'lucide-react';
import { Button } from '../../components/Button/Button';
import { luna } from '../../ipc/luna';
import { useGitStatus } from '../git/use-git';
import type { GitChange } from '@luna/shared';
import styles from './FileTree.module.css';

/** More rows than this are not drawn; the footer says how many were left out. */
export const MAX_ROWS = 2000;
const REFRESH_MS = 4000;

interface TreeProps {
  root: string;
  activePath: string | null;
  /** A folder to expand and show; a new object asks again. */
  reveal?: { path: string } | null;
  onOpen(path: string): void;
}

/** Git marks by file path, plus every folder that holds a change. */
interface Marks {
  files: Map<string, GitChange['status']>;
  dirs: Set<string>;
}

function buildMarks(changes: GitChange[]): Marks {
  const files = new Map<string, GitChange['status']>();
  const dirs = new Set<string>();
  for (const c of changes) {
    files.set(c.path, c.status);
    const parts = c.path.split('/');
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
  }
  return { files, dirs };
}

const NO_MARKS: Marks = { files: new Map(), dirs: new Set() };

export function FileTree(props: TreeProps) {
  const git = useGitStatus(props.root);
  const marks = useMemo(
    () => (git.data?.state === 'ok' ? buildMarks(git.data.changes) : NO_MARKS),
    [git.data],
  );
  return <Folder {...props} marks={marks} dir="." depth={0} />;
}

function Folder({
  root,
  dir,
  depth,
  activePath,
  reveal,
  onOpen,
  marks,
}: TreeProps & { dir: string; depth: number; marks: Marks }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['fs', root, dir],
    queryFn: () => luna.fs.list(root, dir),
    refetchInterval: REFRESH_MS,
  });
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const entries = query.data;
  // Opening a file from elsewhere (e.g. a path in a message) expands the folders that hold it.
  useEffect(() => {
    if (!entries || !activePath) return;
    const prefix = dir === '.' ? '' : `${dir}/`;
    if (!activePath.startsWith(prefix)) return;
    const next = activePath.slice(prefix.length).split('/')[0];
    const target = entries.find((e) => e.kind !== 'file' && e.name === next);
    if (target && activePath !== `${prefix}${next}`) setOpen((o) => ({ ...o, [next]: true }));
  }, [entries, activePath, dir]);
  useEffect(() => {
    if (!entries || !reveal) return;
    const prefix = dir === '.' ? '' : `${dir}/`;
    if (!reveal.path.startsWith(prefix)) return;
    const next = reveal.path.slice(prefix.length).split('/')[0];
    if (entries.some((e) => e.kind !== 'file' && e.name === next))
      setOpen((o) => ({ ...o, [next]: true }));
  }, [entries, reveal, dir]);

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
  if (!entries || entries.length === 0) {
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
                  {marks.files.has(path) && <GitMark status={marks.files.get(path)!} />}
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
                {marks.dirs.has(path) && <span className={styles.dirDot} aria-hidden="true" />}
              </button>
              {expanded && (
                <Folder
                  root={root}
                  dir={path}
                  marks={marks}
                  depth={depth + 1}
                  activePath={activePath}
                  reveal={reveal}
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

function GitMark({ status }: { status: GitChange['status'] }) {
  const { t } = useTranslation();
  return (
    <span className={styles.mark} data-status={status} title={t(`git.status.${status}`)}>
      {status === '?' ? 'U' : status}
      <span className={styles.sr}>{t(`git.status.${status}`)}</span>
    </span>
  );
}
