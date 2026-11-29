import type { UpdateState } from '@luna/shared';

export const RELEASES_PAGE_URL = 'https://github.com/GuilhermeFelix95/lunacode/releases';
const LATEST_RELEASE_API = 'https://api.github.com/repos/GuilhermeFelix95/lunacode/releases/latest';

export interface NativeUpdaterInfo {
  version: string;
  releaseNotes?: string | Array<{ note?: string | null }> | null;
}

/** Narrow interface over `electron-updater`'s `autoUpdater`, injected from bootstrap for testability. */
export interface NativeUpdaterDriver {
  onChecking(fn: () => void): void;
  onAvailable(fn: (info: NativeUpdaterInfo) => void): void;
  onNotAvailable(fn: () => void): void;
  onProgress(fn: (percent: number) => void): void;
  onDownloaded(fn: (info: NativeUpdaterInfo) => void): void;
  onError(fn: (message: string) => void): void;
  checkForUpdates(): Promise<void>;
  downloadUpdate(): Promise<void>;
  quitAndInstall(): void;
}

export interface GithubReleaseSummary {
  version: string;
  url: string;
  notes: string | null;
}

export interface UpdaterServiceDeps {
  currentVersion: string;
  canAutoInstall: boolean;
  driver?: NativeUpdaterDriver;
  openExternal(url: string): Promise<void> | void;
  fetchLatestRelease?: () => Promise<GithubReleaseSummary | null>;
  onChange?: (state: UpdateState) => void;
  now?: () => number;
}

function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0] ?? '';
  const parts = cleaned.split('.');
  if (parts.length < 3) return null;
  const nums = parts.slice(0, 3).map((p) => Number.parseInt(p, 10));
  if (nums.some((n) => Number.isNaN(n) || n < 0)) return null;
  return [nums[0]!, nums[1]!, nums[2]!];
}

/** True when `candidate` is strictly newer than `current` (major.minor.patch). */
export function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i]! !== b[i]!) return a[i]! > b[i]!;
  }
  return false;
}

function normalizeNotes(notes: NativeUpdaterInfo['releaseNotes']): string | null {
  if (!notes) return null;
  if (typeof notes === 'string') return notes.trim() || null;
  const joined = notes
    .map((n) => n.note?.trim())
    .filter(Boolean)
    .join('\n\n');
  return joined || null;
}

async function defaultFetchLatestRelease(): Promise<GithubReleaseSummary | null> {
  const res = await fetch(LATEST_RELEASE_API, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Luna-Updater' },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub API responded with HTTP ${res.status}`);
  const data = (await res.json()) as {
    tag_name?: string;
    html_url?: string;
    body?: string | null;
  };
  if (typeof data.tag_name !== 'string') return null;
  const version = data.tag_name.replace(/^v/i, '');
  const url =
    typeof data.html_url === 'string' && data.html_url.startsWith('https://github.com/')
      ? data.html_url
      : RELEASES_PAGE_URL;
  return {
    version,
    url,
    notes: typeof data.body === 'string' && data.body.trim() ? data.body.trim() : null,
  };
}

/**
 * Manages explicit user-triggered update checks against GitHub Releases.
 * Never phones home automatically on launch; checks only when `check()` is called.
 */
export class UpdaterService {
  private state: UpdateState;
  private readonly fetchLatest: () => Promise<GithubReleaseSummary | null>;
  private readonly now: () => number;

  constructor(private readonly deps: UpdaterServiceDeps) {
    this.fetchLatest = deps.fetchLatestRelease ?? defaultFetchLatestRelease;
    this.now = deps.now ?? Date.now;
    this.state = {
      status: 'idle',
      currentVersion: deps.currentVersion,
      latestVersion: null,
      releaseUrl: null,
      releaseNotes: null,
      progress: null,
      canAutoInstall: deps.canAutoInstall,
      checkedAt: null,
      error: null,
    };

    const driver = deps.driver;
    if (deps.canAutoInstall && driver) {
      driver.onChecking(() => this.patch({ status: 'checking', error: null, progress: null }));
      driver.onAvailable((info) =>
        this.patch({
          status: 'available',
          latestVersion: info.version,
          releaseUrl: `${RELEASES_PAGE_URL}/tag/v${info.version.replace(/^v/i, '')}`,
          releaseNotes: normalizeNotes(info.releaseNotes),
          progress: null,
          checkedAt: this.now(),
          error: null,
        }),
      );
      driver.onNotAvailable(() =>
        this.patch({
          status: 'up-to-date',
          latestVersion: this.state.currentVersion,
          progress: null,
          checkedAt: this.now(),
          error: null,
        }),
      );
      driver.onProgress((percent) =>
        this.patch({
          status: 'downloading',
          progress: Math.max(0, Math.min(100, Math.round(percent))),
        }),
      );
      driver.onDownloaded((info) =>
        this.patch({
          status: 'downloaded',
          latestVersion: info.version,
          progress: 100,
          error: null,
        }),
      );
      driver.onError((message) =>
        this.patch({
          status: 'error',
          progress: null,
          checkedAt: this.now(),
          error: message,
        }),
      );
    }
  }

  getState(): UpdateState {
    return { ...this.state };
  }

  async check(): Promise<UpdateState> {
    if (this.state.status === 'checking' || this.state.status === 'downloading') {
      return this.getState();
    }
    this.patch({ status: 'checking', error: null, progress: null });

    if (this.deps.canAutoInstall && this.deps.driver) {
      try {
        await this.deps.driver.checkForUpdates();
      } catch (err) {
        this.patch({
          status: 'error',
          checkedAt: this.now(),
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return this.getState();
    }

    // Dev / unpackaged fallback: read-only check against GitHub Releases API.
    try {
      const latest = await this.fetchLatest();
      if (latest && isNewerVersion(latest.version, this.state.currentVersion)) {
        this.patch({
          status: 'available',
          latestVersion: latest.version,
          releaseUrl: latest.url,
          releaseNotes: latest.notes,
          checkedAt: this.now(),
          error: null,
        });
      } else {
        this.patch({
          status: 'up-to-date',
          latestVersion: latest?.version ?? this.state.currentVersion,
          releaseUrl: latest?.url ?? RELEASES_PAGE_URL,
          checkedAt: this.now(),
          error: null,
        });
      }
    } catch (err) {
      this.patch({
        status: 'error',
        checkedAt: this.now(),
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return this.getState();
  }

  async download(): Promise<void> {
    if (!this.deps.canAutoInstall || !this.deps.driver) return;
    if (this.state.status !== 'available') return;
    this.patch({ status: 'downloading', progress: 0, error: null });
    try {
      await this.deps.driver.downloadUpdate();
    } catch (err) {
      this.patch({
        status: 'error',
        progress: null,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  install(): void {
    if (!this.deps.canAutoInstall || !this.deps.driver) return;
    if (this.state.status !== 'downloaded') return;
    this.deps.driver.quitAndInstall();
  }

  async openRelease(): Promise<void> {
    const target = this.state.releaseUrl ?? RELEASES_PAGE_URL;
    if (!target.startsWith('https://github.com/')) return;
    await this.deps.openExternal(target);
  }

  private patch(partial: Partial<UpdateState>): void {
    this.state = { ...this.state, ...partial };
    this.deps.onChange?.(this.getState());
  }
}
