import type { ReactNode } from 'react';
import styles from './Workspace.module.css';

export function Workspace({ children }: { children: ReactNode }) {
  return <main className={styles.root}>{children}</main>;
}
