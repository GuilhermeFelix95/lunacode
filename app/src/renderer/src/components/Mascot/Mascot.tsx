import mascot from '../../assets/luna-mascot.png';
import styles from './Mascot.module.css';

interface MascotProps {
  size: number;
  /** Faster, brighter motion, for when a CLI is working. */
  busy?: boolean;
}

/** Luna's panther. The motion is plain CSS over the artwork: breathing, a moon glow and eye shimmer. */
export function Mascot({ size, busy = false }: MascotProps) {
  return (
    <span
      className={styles.root}
      data-busy={busy || undefined}
      style={{ width: size, height: size }}
    >
      <span className={styles.glow} aria-hidden="true" />
      <img className={styles.art} src={mascot} alt="" draggable={false} />
      <span className={`${styles.eye} ${styles.eyeLeft}`} aria-hidden="true" />
      <span className={`${styles.eye} ${styles.eyeRight}`} aria-hidden="true" />
    </span>
  );
}
