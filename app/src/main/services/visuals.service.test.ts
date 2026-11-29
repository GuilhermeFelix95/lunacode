import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { VisualsService } from './visuals.service';

const make = async () => {
  const onChange = vi.fn();
  const dir = await mkdtemp(join(tmpdir(), 'luna-visuals-'));
  return { service: new VisualsService(dir, onChange), onChange };
};

describe('VisualsService', () => {
  it('stores a visual, lists it newest first and tells listeners', async () => {
    const { service, onChange } = await make();
    const a = await service.show('s1', { title: 'One', html: '<p>1</p>' });
    const b = await service.show('s1', { title: 'Two', html: '<p>2</p>' });
    expect((await service.list('s1')).map((v) => v.id)).toEqual([b.id, a.id]);
    expect(await service.get('s1', a.id)).toBe('<p>1</p>');
    expect(onChange).toHaveBeenLastCalledWith({ sessionId: 's1', shown: b.id });
  });

  it('replaces the visual with the same id and keeps its creation time', async () => {
    const { service } = await make();
    const first = await service.show('s1', { title: 'Page', html: 'a', id: 'home' });
    const again = await service.show('s1', { title: 'Page v2', html: 'b', id: 'home' });
    expect(again.createdAt).toBe(first.createdAt);
    expect(await service.list('s1')).toHaveLength(1);
    expect(await service.get('s1', 'home')).toBe('b');
  });

  it('keeps sessions apart and refuses ids that could leave the folder', async () => {
    const { service } = await make();
    await service.show('s1', { title: 'x', html: 'x', id: 'a' });
    expect(await service.list('s2')).toEqual([]);
    await expect(service.show('../evil', { title: 'x', html: 'x' })).rejects.toThrow();
    await expect(service.show('s1', { title: 'x', html: 'x', id: '../a' })).rejects.toThrow();
    expect(await service.get('s1', '../index')).toBeNull();
  });

  it('refuses a missing title, an empty page and one over 512 KB', async () => {
    const { service } = await make();
    await expect(service.show('s1', { title: ' ', html: 'x' })).rejects.toThrow('title');
    await expect(service.show('s1', { title: 't', html: ' ' })).rejects.toThrow('html');
    await expect(
      service.show('s1', { title: 't', html: 'x'.repeat(512 * 1024 + 1) }),
    ).rejects.toThrow('512 KB');
  });

  it('removes a visual', async () => {
    const { service, onChange } = await make();
    const v = await service.show('s1', { title: 't', html: 'x' });
    await service.remove('s1', v.id);
    expect(await service.list('s1')).toEqual([]);
    expect(await service.get('s1', v.id)).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith({ sessionId: 's1' });
  });

  it('drops the oldest visuals past 50 per session', async () => {
    const { service } = await make();
    for (let i = 0; i < 52; i++)
      await service.show('s1', { title: `v${i}`, html: 'x', id: `v${i}` });
    const list = await service.list('s1');
    expect(list).toHaveLength(50);
    expect(await service.get('s1', 'v0')).toBeNull();
  });
});
