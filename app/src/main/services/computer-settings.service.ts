import { readFile, writeFile } from 'node:fs/promises';
import type { ComputerSettings, ComputerLevel } from '@luna/shared';

const LEVELS: ComputerLevel[] = ['open', 'balanced', 'strict'];
const DEFAULTS: ComputerSettings = { enabled: true, level: 'balanced', noticeSeen: false };

/**
 * The user's choices for computer control. It is on by default, at the balanced level, until the
 * user changes it; the notice flag only records that the first-run explanation was shown.
 */
export class ComputerSettingsStore {
  private value: ComputerSettings = { ...DEFAULTS };

  constructor(
    private readonly file: string,
    private readonly onChange: (settings: ComputerSettings) => void = () => undefined,
  ) {}

  async load(): Promise<void> {
    try {
      const saved: unknown = JSON.parse(await readFile(this.file, 'utf8'));
      if (typeof saved === 'object' && saved !== null) {
        const s = saved as Record<string, unknown>;
        this.value = {
          enabled: s['enabled'] !== false,
          level: LEVELS.find((l) => l === s['level']) ?? DEFAULTS.level,
          noticeSeen: s['noticeSeen'] === true,
        };
      }
    } catch {
      this.value = { ...DEFAULTS };
    }
    this.onChange(this.value);
  }

  get(): ComputerSettings {
    return this.value;
  }

  async set(patch: Partial<ComputerSettings>): Promise<ComputerSettings> {
    this.value = {
      enabled: patch.enabled ?? this.value.enabled,
      level: patch.level && LEVELS.includes(patch.level) ? patch.level : this.value.level,
      noticeSeen: patch.noticeSeen ?? this.value.noticeSeen,
    };
    this.onChange(this.value);
    await writeFile(this.file, JSON.stringify(this.value), 'utf8');
    return this.value;
  }
}
