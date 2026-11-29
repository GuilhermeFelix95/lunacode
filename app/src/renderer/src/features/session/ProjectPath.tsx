import { useQuery } from '@tanstack/react-query';
import { luna } from '../../ipc/luna';
import { useLayoutStore } from '../layout/layout.store';
import { useWorkspaceStore } from '../workspace/workspace.store';
import { toProjectPath } from './path-link';
import styles from './ProjectPath.module.css';

/** An inline code span; when it names an existing file of the project it opens that file in Luna. */
export function ProjectPath({
  text,
  localId,
  cwd,
}: {
  text: string;
  localId: string;
  cwd: string;
}) {
  const isHttpUrl = /^https?:\/\/\S+$/i.test(text.trim());
  const path = isHttpUrl ? null : toProjectPath(cwd, text);
  const kind = useQuery({
    queryKey: ['path-kind', cwd, path],
    queryFn: async () => {
      const stat = await luna.fs.stat(cwd, path as string);
      return !stat.exists ? null : stat.isDirectory ? 'folder' : 'file';
    },
    enabled: path !== null,
    staleTime: 10_000,
  });
  const open = useWorkspaceStore((s) => s.open);
  if (isHttpUrl) {
    const url = text.trim();
    return (
      <button
        type="button"
        className={styles.path}
        title={url}
        onClick={() => useLayoutStore.getState().openBrowserUrl(url)}
      >
        <code>{text}</code>
      </button>
    );
  }
  if (!path || !kind.data) return <code>{text}</code>;
  return (
    <button
      type="button"
      className={styles.path}
      onClick={() => {
        if (kind.data === 'folder') {
          useLayoutStore.getState().revealFolder(path);
          return;
        }
        useLayoutStore.setState({ panelOpen: true });
        void open(localId, cwd, path);
      }}
    >
      <code>{text}</code>
    </button>
  );
}
