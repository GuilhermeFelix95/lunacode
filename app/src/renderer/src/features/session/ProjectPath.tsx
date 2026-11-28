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
  const path = toProjectPath(cwd, text);
  const exists = useQuery({
    queryKey: ['path-exists', cwd, path],
    queryFn: async () => (await luna.fs.stat(cwd, path as string)).exists,
    enabled: path !== null,
    staleTime: 10_000,
  });
  const open = useWorkspaceStore((s) => s.open);
  if (!path || !exists.data) return <code>{text}</code>;
  return (
    <button
      type="button"
      className={styles.path}
      onClick={() => {
        useLayoutStore.setState({ panelOpen: true });
        void open(localId, cwd, path);
      }}
    >
      <code>{text}</code>
    </button>
  );
}
