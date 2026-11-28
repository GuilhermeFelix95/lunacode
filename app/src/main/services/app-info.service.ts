import type { AppInfo } from '@luna/shared';

export class AppInfoService {
  constructor(private readonly info: AppInfo) {}

  getInfo(): AppInfo {
    return { ...this.info };
  }
}
