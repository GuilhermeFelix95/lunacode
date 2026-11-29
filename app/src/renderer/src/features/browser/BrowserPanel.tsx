import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { BrowserState } from '@luna/shared';
import { ArrowLeft, ArrowRight, Bot, Plus, RotateCw, X } from 'lucide-react';
import { useOverlayOpen } from '../../components/overlay/overlay';
import { luna } from '../../ipc/luna';
import styles from './BrowserPanel.module.css';
const MAX_TABS = 8;

function tabLabel(url: string, title: string, blank: string): string {
  if (title) return title;
  try {
    return new URL(url).host || blank;
  } catch {
    return blank;
  }
}

const IDLE: BrowserState = {
  cwd: '',
  tabs: [],
  activeTab: 0,
  url: '',
  title: '',
  canGoBack: false,
  canGoForward: false,
  loading: false,
  failed: false,
};

/**
 * Page of one project folder. The page is drawn by the main process over `viewport`, and
 * it only exists while this panel is mounted: leaving the tab frees its memory.
 */
export function BrowserPanel({ cwd, openUrl }: { cwd: string; openUrl?: string | null }) {
  const { t } = useTranslation();
  const viewport = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<BrowserState>({ ...IDLE, cwd });
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [agents, setAgents] = useState(true);
  const covered = useOverlayOpen();
  const coveredRef = useRef(covered);
  const syncRef = useRef<() => void>(() => undefined);
  // Only the address given when the tab opens: it loads once the page exists.
  const firstUrl = useRef(openUrl);

  useEffect(() => {
    void luna.browser.getAgentControl().then(setAgents);
  }, []);

  const toggleAgents = () => {
    const next = !agents;
    setAgents(next);
    void luna.browser.setAgentControl(next);
  };

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const bounds = () => {
      // The native page paints over the interface: step aside while a menu or dialog is open.
      // The panel slides shut without unmounting; its content turns hidden once it is closed.
      if (coveredRef.current || getComputedStyle(el).visibility === 'hidden')
        return { x: -4000, y: 0, width: 1000, height: 700 };
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    };
    const offState = luna.browser.onState((next) => {
      if (next.cwd === cwd) setState(next);
    });
    void luna.browser.show(cwd, bounds()).then((next) => {
      setState(next);
      if (firstUrl.current) void luna.browser.navigate(cwd, firstUrl.current);
      firstUrl.current = null;
    });
    let last = '';
    const sync = () => {
      const next = bounds();
      const key = JSON.stringify(next);
      if (key === last) return;
      last = key;
      void luna.browser.setBounds(cwd, next);
    };
    syncRef.current = sync;
    // The panel moves while it opens or closes without resizing, which no observer reports.
    let frame = requestAnimationFrame(function tick() {
      sync();
      frame = requestAnimationFrame(tick);
    });
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    window.addEventListener('resize', sync);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', sync);
      offState();
      void luna.browser.hide(cwd);
    };
  }, [cwd]);

  useEffect(() => {
    coveredRef.current = covered;
    syncRef.current();
  }, [covered]);

  useEffect(() => {
    if (!editing) setDraft(state.url);
  }, [state.url, editing]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void luna.browser.navigate(cwd, draft).then((ok) => setInvalid(!ok));
  };

  return (
    <div className={styles.root}>
      <div className={styles.tabs} role="tablist" aria-label={t('browser.tabs')}>
        {state.tabs.map((tab) => (
          <div
            key={tab.id}
            className={styles.tab}
            data-active={tab.id === state.activeTab || undefined}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab.id === state.activeTab}
              className={styles.tabLabel}
              title={tab.url || undefined}
              onClick={() => void luna.browser.tab(cwd, 'select', { id: tab.id })}
            >
              {tabLabel(tab.url, tab.title, t('browser.newTab'))}
            </button>
            <button
              type="button"
              className={styles.tabClose}
              aria-label={t('browser.closeTab')}
              onClick={() => void luna.browser.tab(cwd, 'close', { id: tab.id })}
            >
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        ))}
        <button
          type="button"
          className={styles.iconButton}
          aria-label={t('browser.newTab')}
          title={t('browser.newTab')}
          disabled={state.tabs.length >= MAX_TABS}
          onClick={() => void luna.browser.tab(cwd, 'new')}
        >
          <Plus size={14} aria-hidden="true" />
        </button>
      </div>
      <form className={styles.bar} onSubmit={submit}>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={t('browser.back')}
          disabled={!state.canGoBack}
          onClick={() => void luna.browser.nav(cwd, 'back')}
        >
          <ArrowLeft size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={t('browser.forward')}
          disabled={!state.canGoForward}
          onClick={() => void luna.browser.nav(cwd, 'forward')}
        >
          <ArrowRight size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={t('browser.reload')}
          onClick={() => void luna.browser.nav(cwd, 'reload')}
        >
          <RotateCw size={14} aria-hidden="true" data-spinning={state.loading} />
        </button>
        <input
          className={styles.address}
          value={draft}
          placeholder={t('browser.placeholder')}
          aria-label={t('browser.address')}
          aria-invalid={invalid}
          spellCheck={false}
          onChange={(e) => {
            setDraft(e.target.value);
            setInvalid(false);
          }}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
        />
        <button
          type="button"
          className={styles.iconButton}
          aria-label={t('browser.agents')}
          title={t(agents ? 'browser.agentsOn' : 'browser.agentsOff')}
          aria-pressed={agents}
          data-active={agents}
          onClick={toggleAgents}
        >
          <Bot size={14} aria-hidden="true" />
        </button>
      </form>
      {invalid && (
        <p className={styles.notice} role="alert">
          {t('browser.invalid')}
        </p>
      )}
      {state.failed && (
        <p className={styles.notice} role="alert">
          {t('browser.failed')}
        </p>
      )}
      {!state.url && !state.loading && <p className={styles.notice}>{t('browser.empty')}</p>}
      <div className={styles.viewport} ref={viewport} />
    </div>
  );
}
