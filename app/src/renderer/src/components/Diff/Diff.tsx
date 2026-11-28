import type { Hunk } from '../../features/session/diff';
import styles from './Diff.module.css';

const MARK = { add: '+', del: '−', ctx: ' ' } as const;

interface DiffProps {
  hunks: Hunk[];
  /** Header shown above each hunk when there is more than one. */
  hunkLabel?: (index: number, total: number) => string;
  /** Makes the diff scroll inside itself past this height (px). */
  maxHeight?: number;
}

/** Unified diff. Read-only; colour is never the only signal (each line has a +/− mark). */
export function Diff({ hunks, hunkLabel, maxHeight }: DiffProps) {
  return (
    <div
      className={styles.diff}
      style={maxHeight ? { maxHeight } : undefined}
      // Scrollable region must be reachable by keyboard.
      tabIndex={maxHeight ? 0 : undefined}
      role="region"
    >
      {hunks.map((hunk, h) => (
        <div key={h}>
          {hunkLabel && hunks.length > 1 && (
            <div className={styles.hunk}>{hunkLabel(h, hunks.length)}</div>
          )}
          {hunk.lines.map((line, i) => (
            <div key={i} className={styles.line} data-type={line.type}>
              <span className={styles.mark} aria-hidden="true">
                {MARK[line.type]}
              </span>
              <span className={styles.text}>{line.text || ' '}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
