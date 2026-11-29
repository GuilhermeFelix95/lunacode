import { useAppInfo } from '../app-info/use-app-info';
import { useLayoutStore } from '../layout/layout.store';
import { PanelToggle } from '../layout/PanelToggle';
import styles from './SidebarHead.module.css';

/** Top row of the sidebar: holds its own collapse toggle, which stays in place when collapsed. */
export function SidebarHead() {
  const { data } = useAppInfo();
  const sidebarOpen = useLayoutStore((s) => s.sidebarOpen);
  return (
    <div className={styles.root}>
      <PanelToggle side="left" />
      {data?.isDev && sidebarOpen && <span className={styles.dev}>dev</span>}
    </div>
  );
}
