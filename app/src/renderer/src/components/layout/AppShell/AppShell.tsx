import type { ReactNode } from 'react';
import { Sidebar } from '../Sidebar/Sidebar';
import { StatusBar } from '../StatusBar/StatusBar';
import { Workspace } from '../Workspace/Workspace';
import styles from './AppShell.module.css';

interface AppShellProps {
  sidebar: ReactNode;
  workspace: ReactNode;
  statusBar: ReactNode;
}

export function AppShell({ sidebar, workspace, statusBar }: AppShellProps) {
  return (
    <div className={styles.root}>
      <Sidebar>{sidebar}</Sidebar>
      <Workspace>{workspace}</Workspace>
      <StatusBar>{statusBar}</StatusBar>
    </div>
  );
}
