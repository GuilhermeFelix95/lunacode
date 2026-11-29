import { describe, expect, it } from 'vitest';
import { AppInfoService } from './app-info.service';

describe('AppInfoService', () => {
  it('returns a copy of the app info', () => {
    const info = { name: 'Luna', version: '1.0.0', platform: 'win32', isDev: false };
    const result = new AppInfoService(info).getInfo();
    expect(result).toEqual(info);
    expect(result).not.toBe(info);
  });
});
