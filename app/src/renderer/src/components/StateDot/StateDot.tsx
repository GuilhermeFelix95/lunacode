import styles from './StateDot.module.css';

export type SessionStatus = 'working' | 'needs-you' | 'idle' | 'failed';

/** Decorative: the state is always also available as text next to it. */
export function StateDot({ status }: { status: SessionStatus }) {
  return <span className={styles.dot} data-status={status} aria-hidden="true" />;
}
