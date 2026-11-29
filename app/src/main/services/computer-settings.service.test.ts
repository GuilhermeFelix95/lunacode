import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ComputerSettingsStore } from './computer-settings.service';

const tmp = async () => join(await mkdtemp(join(tmpdir(), 'luna-computer-')), 'c.json');

describe('ComputerSettingsStore', () => {
  it('is on at the balanced level until the user changes it', async () => {
    const store = new ComputerSettingsStore(await tmp());
    await store.load();
    expect(store.get()).toEqual({ enabled: true, level: 'balanced', noticeSeen: false });
  });

  it('keeps changes on disk and tells listeners', async () => {
    const file = await tmp();
    const onChange = vi.fn();
    const store = new ComputerSettingsStore(file, onChange);
    await store.set({ level: 'strict', noticeSeen: true });
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({
      enabled: true,
      level: 'strict',
      noticeSeen: true,
    });
    const again = new ComputerSettingsStore(file);
    await again.load();
    expect(again.get().level).toBe('strict');
    expect(onChange).toHaveBeenCalled();
  });

  it('falls back to defaults for unknown values', async () => {
    const file = await tmp();
    await writeFile(file, JSON.stringify({ enabled: false, level: 'wild' }));
    const store = new ComputerSettingsStore(file);
    await store.load();
    expect(store.get()).toEqual({ enabled: false, level: 'balanced', noticeSeen: false });
  });
});
