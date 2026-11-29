import styles from './GtaEditionTag.module.css';

interface Props {
  cliName?: string;
}

/** Pink neon script badge shown in the header and status bar when the GTA VI theme is active. */
export function GtaEditionTag({ cliName }: Props) {
  return (
    <span className={styles.root}>
      {cliName && <span className={styles.cli}>{cliName}</span>}
      <span className={styles.script}>GTA VI Edition</span>
    </span>
  );
}
