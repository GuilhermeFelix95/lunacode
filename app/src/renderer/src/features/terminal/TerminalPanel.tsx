import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Plus, X } from 'lucide-react';
import { Menu } from '../../components/Menu/Menu';
import { attachTerminal, fitTerminal, focusTerminal } from './terminal-registry';
import { useTerminalStore } from './terminal.store';
import styles from './TerminalPanel.module.css';

/** Terminals of one project folder. Shells keep running while this panel is hidden. */
export function TerminalPanel({ cwd }: { cwd: string }) {
  const { t } = useTranslation();
  const allTabs = useTerminalStore((s) => s.tabs);
  const activeId = useTerminalStore((s) => s.activeByCwd[cwd]);
  const shells = useTerminalStore((s) => s.shells);
  const shellId = useTerminalStore((s) => s.shellId);
  const error = useTerminalStore((s) => s.error);
  const pendingClose = useTerminalStore((s) => s.pendingClose);
  const focusRequest = useTerminalStore((s) => s.focusRequest);
  const { create, ensure, close, requestClose, cancelClose, setActive, setShell, loadShells } =
    useTerminalStore.getState();
  const tabs = allTabs.filter((tab) => tab.cwd === cwd);
  const active = tabs.find((tab) => tab.id === activeId);
  const body = useRef<HTMLDivElement>(null);
  const [shellMenu, setShellMenu] = useState(false);

  useEffect(() => {
    void loadShells();
  }, [loadShells]);

  // A folder with no terminal gets one the first time its panel opens.
  useEffect(() => {
    void ensure(cwd);
  }, [cwd, ensure]);

  useEffect(() => {
    const el = body.current;
    if (!el || !active) return;
    attachTerminal(active.id, el);
    const observer = new ResizeObserver(() => fitTerminal(active.id));
    observer.observe(el);
    return () => observer.disconnect();
  }, [active]);

  useEffect(() => {
    if (active) focusTerminal(active.id);
  }, [active, focusRequest]);

  return (
    <div className={styles.root}>
      <div className={styles.bar}>
        <div className={styles.tabs} role="tablist" aria-label={t('terminal.tabs')}>
          {tabs.map((tab) => (
            <div key={tab.id} className={styles.tab} data-active={tab.id === activeId}>
              <button
                type="button"
                role="tab"
                aria-selected={tab.id === activeId}
                className={styles.tabButton}
                onClick={() => setActive(cwd, tab.id)}
              >
                {tab.title}
              </button>
              <button
                type="button"
                className={styles.iconButton}
                aria-label={t('terminal.close', { name: tab.title })}
                onClick={() => void requestClose(tab.id)}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        <div className={styles.add}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label={t('terminal.new')}
            title={t('terminal.new')}
            onClick={() => void create(cwd)}
          >
            <Plus size={14} aria-hidden="true" />
          </button>
          {shells.length > 1 && (
            <button
              type="button"
              className={styles.iconButton}
              aria-label={t('terminal.shell')}
              title={t('terminal.shell')}
              aria-haspopup="menu"
              aria-expanded={shellMenu}
              onClick={() => setShellMenu((o) => !o)}
            >
              <ChevronDown size={12} aria-hidden="true" />
            </button>
          )}
          {shellMenu && (
            <div className={styles.popup}>
              <Menu
                label={t('terminal.shell')}
                onClose={() => setShellMenu(false)}
                entries={shells.map((sh) => ({
                  id: sh.id,
                  label: sh.name,
                  selected:
                    sh.id === (shells.some((x) => x.id === shellId) ? shellId : shells[0]?.id),
                  onSelect: () => {
                    setShell(sh.id);
                    void create(cwd);
                  },
                }))}
              />
            </div>
          )}
        </div>
      </div>
      {error && (
        <p className={styles.notice} role="alert">
          {t('terminal.error')}
        </p>
      )}
      {pendingClose && tabs.some((tab) => tab.id === pendingClose) && (
        <div className={styles.confirm} role="alertdialog" aria-label={t('terminal.confirmClose')}>
          <span>{t('terminal.confirmClose')}</span>
          <button type="button" className={styles.confirmButton} onClick={cancelClose}>
            {t('terminal.keepOpen')}
          </button>
          <button
            type="button"
            className={styles.confirmButton}
            data-danger="true"
            onClick={() => close(pendingClose)}
          >
            {t('terminal.closeAnyway')}
          </button>
        </div>
      )}
      {active?.exitCode != null && (
        <p className={styles.notice} role="status">
          {t('terminal.exited', { code: active.exitCode })}
        </p>
      )}
      {tabs.length === 0 && !error ? (
        <p className={styles.notice}>{t('terminal.empty')}</p>
      ) : (
        <div className={styles.body} ref={body} />
      )}
    </div>
  );
}
