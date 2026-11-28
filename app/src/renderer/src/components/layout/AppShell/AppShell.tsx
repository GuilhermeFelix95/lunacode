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
  statusBar: ReactNode;
}

export function AppShell({ sidebar, workspace, panel, sidebarOpen, statusBar }: AppShellProps) {
  return (
    <div className={styles.root} data-sidebar={sidebarOpen ? 'open' : 'closed'}>
      {sidebarOpen && <Sidebar>{sidebar}</Sidebar>}
      <Workspace>{workspace}</Workspace>
      {panel}
      <StatusBar>{statusBar}</StatusBar>
    </div>
  );
}
