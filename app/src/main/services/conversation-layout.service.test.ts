import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConversationLayoutService, type ConversationLayout } from './conversation-layout.service';

describe('ConversationLayoutService', () => {
  let directory: string;
  let filePath: string;

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'luna-layout-'));
    filePath = path.join(directory, 'layout.json');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('returns an empty layout when the file does not exist', async () => {
    await expect(new ConversationLayoutService(filePath).load()).resolves.toEqual({
      sessions: [],
      activeLocalId: null,
      onboardingComplete: false,
    });
  });

  it('roundtrips only session metadata', async () => {
    const layout: ConversationLayout = {
      sessions: [
        {
          cliId: 'codex',
          folder: 'C:/project',
          nativeSessionId: 'native-1',
          localId: 'local-1',
          interrupted: true,
        },
      ],
      activeLocalId: 'local-1',
      onboardingComplete: true,
    };
    const service = new ConversationLayoutService(filePath);

    await service.save(layout);

    await expect(service.load()).resolves.toEqual(layout);
    expect(await readFile(filePath, 'utf8')).not.toMatch(/prompt|response|credential|token/i);
  });

  it('serializes concurrent saves and keeps the last requested layout', async () => {
    const service = new ConversationLayoutService(filePath);
    const first: ConversationLayout = {
      sessions: [],
      activeLocalId: null,
      onboardingComplete: false,
    };
    const last: ConversationLayout = {
      sessions: [
        { cliId: 'claude-code', folder: 'C:/project', localId: 'local-2', interrupted: false },
      ],
      activeLocalId: 'local-2',
      onboardingComplete: true,
    };

    await Promise.all([service.save(first), service.save(last)]);

    await expect(service.load()).resolves.toEqual(last);
  });

  it('rejects malformed data and properties outside the metadata schema', async () => {
    const service = new ConversationLayoutService(filePath);

    await expect(
      service.save({
        sessions: [{ cliId: 'codex', folder: '', localId: 'local-1', interrupted: false }],
        activeLocalId: null,
        onboardingComplete: false,
      }),
    ).rejects.toThrow('Invalid conversation layout');

    await service.save({
      sessions: [],
      activeLocalId: null,
      onboardingComplete: false,
    });
    const fileWithUnexpectedData = JSON.stringify({
      sessions: [
        {
          cliId: 'codex',
          folder: 'C:/project',
          localId: 'local-1',
          interrupted: false,
          prompt: 'secret',
        },
      ],
      activeLocalId: null,
      onboardingComplete: false,
    });
    await writeFile(filePath, fileWithUnexpectedData);

    await expect(service.load()).rejects.toThrow('Invalid conversation layout');
  });
});
