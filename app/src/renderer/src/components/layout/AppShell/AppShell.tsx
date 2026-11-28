import type { ReactNode } from 'react';
import { Sidebar } from '../Sidebar/Sidebar';
import { StatusBar } from '../StatusBar/StatusBar';
import { Workspace } from '../Workspace/Workspace';
import styles from './AppShell.module.css';

interface AppShellProps {
  sidebar: ReactNode;
  workspace: ReactNode;
  panel?: ReactNode;
  sidebarOpen: boolean;
  panelOpen: boolean;
  statusBar: ReactNode;
}

export function AppShell({
  sidebar,
  workspace,
  panel,
  sidebarOpen,
  panelOpen,
  statusBar,
}: AppShellProps) {
  return (
    <div
      className={styles.root}
      data-sidebar={sidebarOpen ? 'open' : 'closed'}
      data-panel={panelOpen ? 'open' : 'closed'}
    >
      <Sidebar>{sidebar}</Sidebar>
      <Workspace>{workspace}</Workspace>
      <div className={styles.panel} inert={!panelOpen}>
        {panel}
      </div>
      <StatusBar>{statusBar}</StatusBar>
    </div>
  );
}
