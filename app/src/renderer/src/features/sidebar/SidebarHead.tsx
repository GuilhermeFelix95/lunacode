import { PanelToggle } from '../layout/PanelToggle';
import styles from './SidebarHead.module.css';

/** Top row of the sidebar: holds its own collapse toggle, which stays in place when collapsed. */
export function SidebarHead() {
  return (
    <div className={styles.root}>
      <PanelToggle side="left" />
    </div>
  );
}
