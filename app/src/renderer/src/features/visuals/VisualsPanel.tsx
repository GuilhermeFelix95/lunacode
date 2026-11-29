import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Visual } from '@luna/shared';
import { Copy, ExternalLink, Moon, Smartphone, Sun, Trash2 } from 'lucide-react';
import { luna } from '../../ipc/luna';
import { relativeTime } from '../git/relative-time';
import styles from './VisualsPanel.module.css';

const PHONE_W = 390;
const PHONE_H = 844;
const PAD = 8;

interface Props {
  sessionId: string;
  /** The visual to select, set when an agent has just shown one. */
  shown: string | null;
  onOpenInBrowser(url: string): void;
}

/** The pages agents showed in this session, with a live preview of the selected one. */
export function VisualsPanel({ sessionId, shown, onOpenInBrowser }: Props) {
  const { t, i18n } = useTranslation();
  const [visuals, setVisuals] = useState<Visual[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [dark, setDark] = useState(() => document.documentElement.dataset['theme'] !== 'light');
  const [phone, setPhone] = useState(false);
  const [copied, setCopied] = useState(false);

  // The phone view is a whole 390x844 screen, shrunk to fit the panel so it never needs scrolling.
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !phone) return;
    const fit = () => {
      const w = stage.clientWidth - 2 * PAD;
      const h = stage.clientHeight - PAD;
      setScale(Math.max(0.3, Math.min(1, w / PHONE_W, h / PHONE_H)));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [phone, visuals.length]);

  const refresh = useCallback(
    () => void luna.visuals.list(sessionId).then(setVisuals),
    [sessionId],
  );
  useEffect(() => {
    refresh();
    return luna.visuals.onChanged((change) => {
      if (change.sessionId === sessionId) refresh();
    });
  }, [sessionId, refresh]);

  useEffect(() => {
    if (shown) setSelected(shown);
  }, [shown]);

  const current = visuals.find((v) => v.id === selected) ?? visuals[0];
  const currentId = current?.id;
  const stamp = current?.updatedAt;
  useEffect(() => {
    setSrc(null);
    if (!currentId) return;
    let alive = true;
    void luna.visuals.viewUrl(sessionId, currentId).then((url) => {
      if (alive && url) {
        const device = phone ? '&device=mobile' : '';
        setSrc(`${url}?theme=${dark ? 'dark' : 'light'}${device}&v=${stamp ?? 0}`);
      }
    });
    return () => {
      alive = false;
    };
  }, [sessionId, currentId, stamp, dark, phone]);

  if (!current) {
    return (
      <div className={styles.empty}>
        <strong>{t('visuals.emptyTitle')}</strong>
        <span>{t('visuals.empty')}</span>
      </div>
    );
  }

  const copy = () => {
    void luna.visuals.get(sessionId, current.id).then((html) => {
      if (html === null) return;
      void navigator.clipboard.writeText(html).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      });
    });
  };
  const openInBrowser = () => {
    void luna.visuals.viewUrl(sessionId, current.id).then((url) => {
      if (url) onOpenInBrowser(url);
    });
  };

  return (
    <div className={styles.root}>
      <ul className={styles.list} aria-label={t('visuals.list')}>
        {visuals.map((v) => (
          <li key={v.id}>
            <button
              type="button"
              className={styles.item}
              aria-current={v.id === current.id}
              onClick={() => setSelected(v.id)}
            >
              <span className={styles.title}>{v.title}</span>
              <span className={styles.time}>{relativeTime(v.updatedAt / 1000, i18n.language)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.bar}>
        <button
          type="button"
          title={t(dark ? 'visuals.light' : 'visuals.dark')}
          aria-label={t(dark ? 'visuals.light' : 'visuals.dark')}
          onClick={() => setDark(!dark)}
        >
          {dark ? <Sun size={14} aria-hidden="true" /> : <Moon size={14} aria-hidden="true" />}
        </button>
        <button
          type="button"
          title={t('visuals.phone')}
          aria-label={t('visuals.phone')}
          aria-pressed={phone}
          onClick={() => setPhone(!phone)}
        >
          <Smartphone size={14} aria-hidden="true" />
        </button>
        <span className={styles.grow} />
        <button
          type="button"
          title={t('visuals.openInBrowser')}
          aria-label={t('visuals.openInBrowser')}
          onClick={openInBrowser}
        >
          <ExternalLink size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          title={t(copied ? 'visuals.copied' : 'visuals.copy')}
          aria-label={t('visuals.copy')}
          onClick={copy}
        >
          <Copy size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          title={t('visuals.remove')}
          aria-label={t('visuals.remove')}
          onClick={() => void luna.visuals.remove(sessionId, current.id)}
        >
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.stage} ref={stageRef}>
        {src && (
          <div
            className={phone ? styles.phoneBox : styles.fullBox}
            style={phone ? { width: PHONE_W * scale, height: PHONE_H * scale } : undefined}
          >
            <iframe
              key={current.id}
              className={phone ? styles.phone : styles.frame}
              style={phone ? { transform: `scale(${scale})` } : undefined}
              title={current.title}
              src={src}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
            />
          </div>
        )}
      </div>
    </div>
  );
}
