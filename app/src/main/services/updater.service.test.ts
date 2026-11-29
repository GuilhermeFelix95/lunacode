import { describe, expect, it, vi } from 'vitest';
import {
  isNewerVersion,
  RELEASES_PAGE_URL,
  UpdaterService,
  type NativeUpdaterDriver,
  type NativeUpdaterInfo,
} from './updater.service';

function createFakeDriver() {
  let onChecking: () => void = () => undefined;
  let onAvailable: (info: NativeUpdaterInfo) => void = () => undefined;
  let onNotAvailable: () => void = () => undefined;
  let onProgress: (p: number) => void = () => undefined;
  let onDownloaded: (info: NativeUpdaterInfo) => void = () => undefined;
  let onError: (msg: string) => void = () => undefined;

  const driver: NativeUpdaterDriver = {
    onChecking: (fn) => {
      onChecking = fn;
    },
    onAvailable: (fn) => {
      onAvailable = fn;
    },
    onNotAvailable: (fn) => {
      onNotAvailable = fn;
    },
    onProgress: (fn) => {
      onProgress = fn;
    },
    onDownloaded: (fn) => {
      onDownloaded = fn;
    },
    onError: (fn) => {
      onError = fn;
    },
    checkForUpdates: vi.fn(async () => {
      onChecking();
      onAvailable({ version: '1.1.0', releaseNotes: 'New features!' });
    }),
    downloadUpdate: vi.fn(async () => {
      onProgress(42.6);
      onDownloaded({ version: '1.1.0' });
    }),
    quitAndInstall: vi.fn(),
  };

  return {
    driver,
    emitNotAvailable: () => onNotAvailable(),
    emitError: (m: string) => onError(m),
  };
}

describe('isNewerVersion', () => {
  it('compares semantic versions with or without v prefix', () => {
    expect(isNewerVersion('1.0.0', '0.0.0')).toBe(true);
    expect(isNewerVersion('v1.2.0', '1.1.9')).toBe(true);
    expect(isNewerVersion('1.0.1', '1.0.0')).toBe(true);
    expect(isNewerVersion('1.0.0', '1.0.0')).toBe(false);
    expect(isNewerVersion('0.9.9', '1.0.0')).toBe(false);
    expect(isNewerVersion('invalid', '1.0.0')).toBe(false);
  });
});

describe('UpdaterService', () => {
  it('runs packaged check -> download -> install lifecycle via native driver', async () => {
    const { driver } = createFakeDriver();
    const statuses: string[] = [];
    const svc = new UpdaterService({
      currentVersion: '1.0.0',
      canAutoInstall: true,
      driver,
      openExternal: vi.fn(),
      onChange: (s) => statuses.push(s.status),
      now: () => 12345,
    });

    const afterCheck = await svc.check();
    expect(afterCheck.status).toBe('available');
    expect(afterCheck.latestVersion).toBe('1.1.0');
    expect(afterCheck.releaseNotes).toBe('New features!');
    expect(afterCheck.checkedAt).toBe(12345);

    await svc.download();
    expect(svc.getState().status).toBe('downloaded');
    expect(svc.getState().progress).toBe(100);

    svc.install();
    expect(driver.quitAndInstall).toHaveBeenCalledTimes(1);
    expect(statuses).toContain('downloading');
  });

  it('uses GitHub Releases fallback in dev mode and opens release URL safely', async () => {
    const openExternal = vi.fn();
    const svc = new UpdaterService({
      currentVersion: '1.0.0',
      canAutoInstall: false,
      openExternal,
      fetchLatestRelease: async () => ({
        version: '1.2.0',
        url: 'https://github.com/GuilhermeFelix95/lunacode/releases/tag/v1.2.0',
        notes: 'Release notes',
      }),
    });

    const state = await svc.check();
    expect(state.status).toBe('available');
    expect(state.latestVersion).toBe('1.2.0');

    await svc.openRelease();
    expect(openExternal).toHaveBeenCalledWith(
      'https://github.com/GuilhermeFelix95/lunacode/releases/tag/v1.2.0',
    );
  });

  it('reports up-to-date when no GitHub release exists yet (null)', async () => {
    const svc = new UpdaterService({
      currentVersion: '1.0.0',
      canAutoInstall: false,
      openExternal: vi.fn(),
      fetchLatestRelease: async () => null,
    });

    const state = await svc.check();
    expect(state.status).toBe('up-to-date');
    expect(state.releaseUrl).toBe(RELEASES_PAGE_URL);
  });
});
