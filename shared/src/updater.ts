export type UpdateStatus =
  'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error';

/** Live state of Luna's explicit GitHub Releases updater. */
export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion: string | null;
  releaseUrl: string | null;
  releaseNotes: string | null;
  /** Download percentage (0–100) while downloading. */
  progress: number | null;
  /** True when packaged with native electron-updater; false in dev (links to GitHub Release). */
  canAutoInstall: boolean;
  checkedAt: number | null;
  error: string | null;
}
