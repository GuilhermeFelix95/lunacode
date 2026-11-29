import {
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Sidebar } from '../Sidebar/Sidebar';
import { StatusBar } from '../StatusBar/StatusBar';
import { Workspace } from '../Workspace/Workspace';
import styles from './AppShell.module.css';

const DEFAULT_PANEL = 300;
const MIN_PANEL = 240;
/** Room kept for the sidebar and a usable workspace. */
const MAX_MARGIN = 464;

interface AppShellProps {
  sidebar: ReactNode;
  workspace: ReactNode;
  panel?: ReactNode;
  sidebarOpen: boolean;
  panelOpen: boolean;
  /** Width of the panel in px; null keeps the default. */
  panelWidth: number | null;
  onPanelResize(width: number): void;
  /** A panel exists (collapses to a 44px rail instead of disappearing). */
  hasPanel: boolean;
  statusBar: ReactNode;
}

export function AppShell({
  sidebar,
  workspace,
  panel,
  sidebarOpen,
  panelOpen,
  panelWidth,
  onPanelResize,
  hasPanel,
  statusBar,
}: AppShellProps) {
  const [resizing, setResizing] = useState(false);
  const clamp = (width: number): number =>
    Math.round(Math.min(Math.max(width, MIN_PANEL), window.innerWidth - MAX_MARGIN));
  const drag = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.buttons === 1) onPanelResize(clamp(window.innerWidth - event.clientX));
  };
  const nudge = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = event.key === 'ArrowLeft' ? 24 : event.key === 'ArrowRight' ? -24 : 0;
    if (!step) return;
    event.preventDefault();
    onPanelResize(clamp((panelWidth ?? DEFAULT_PANEL) + step));
  };
  return (
    <div
      className={styles.root}
      style={panelWidth ? ({ '--panel-width': `${panelWidth}px` } as CSSProperties) : undefined}
      data-resizing={resizing}
      data-sidebar={sidebarOpen ? 'open' : 'closed'}
      data-panel={panelOpen ? 'open' : hasPanel ? 'closed' : 'none'}
    >
      <Sidebar>{sidebar}</Sidebar>
      <Workspace>{workspace}</Workspace>
      {panelOpen && (
        <div
          className={styles.handle}
          role="separator"
          aria-orientation="vertical"
          aria-valuenow={panelWidth ?? DEFAULT_PANEL}
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setResizing(true);
          }}
          onPointerMove={drag}
          onPointerUp={() => setResizing(false)}
          onPointerCancel={() => setResizing(false)}
          onKeyDown={nudge}
        />
      )}
      <div className={styles.panel} data-open={panelOpen}>
        {panel}
      </div>
      <StatusBar>{statusBar}</StatusBar>
    </div>
  );
}
