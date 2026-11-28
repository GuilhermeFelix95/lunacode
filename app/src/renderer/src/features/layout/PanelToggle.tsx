import { useTranslation } from 'react-i18next';
import { PanelLeft, PanelRight } from 'lucide-react';
import { useLayoutStore } from './layout.store';
import styles from './PanelToggle.module.css';

/** Header button that minimizes or expands the left sidebar, or collapses or expands the right panel. */
export function PanelToggle({ side }: { side: 'left' | 'right' }) {
  const { t } = useTranslation();
  const open = useLayoutStore((s) => (side === 'left' ? s.sidebarOpen : s.panelOpen));
  const toggle = useLayoutStore((s) => (side === 'left' ? s.toggleSidebar : s.togglePanel));
  const label = t(side === 'left' ? 'layout.sidebar' : 'layout.panel');
  const Icon = side === 'left' ? PanelLeft : PanelRight;

  return (
    <button
      type="button"
      className={styles.btn}
      data-side={side}
      aria-pressed={open}
      aria-label={label}
      title={label}
      onClick={toggle}
    >
      <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
