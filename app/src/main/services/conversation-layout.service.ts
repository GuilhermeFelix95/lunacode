import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface ConversationSessionMetadata {
  cliId: string;
  folder: string;
  nativeSessionId?: string;
  localId: string;
  interrupted: boolean;
}

export interface ConversationLayout {
  sessions: ConversationSessionMetadata[];
  activeLocalId: string | null;
  onboardingComplete: boolean;
}

const emptyLayout = (): ConversationLayout => ({
  sessions: [],
  activeLocalId: null,
  onboardingComplete: false,
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function validateLayout(value: unknown): ConversationLayout {
  if (!isRecord(value)) throw new Error('Invalid conversation layout');
  const keys = Object.keys(value);
  if (
    keys.some((key) => !['sessions', 'activeLocalId', 'onboardingComplete'].includes(key)) ||
    !Array.isArray(value.sessions) ||
    (value.activeLocalId !== null && !isNonEmptyString(value.activeLocalId)) ||
    typeof value.onboardingComplete !== 'boolean'
  ) {
    throw new Error('Invalid conversation layout');
  }

  const sessions: ConversationSessionMetadata[] = [];
  const localIds = new Set<string>();
  for (const item of value.sessions) {
    if (!isRecord(item)) throw new Error('Invalid conversation layout');
    const sessionKeys = Object.keys(item);
    if (
      sessionKeys.some(
        (key) =>
          ![
            'cliId',
            'folder',
            'nativeSessionId',
            'localId',
            'interrupted',
            'permissionMode',
            'effort',
            'model',
          ].includes(key),
      ) ||
      !isNonEmptyString(item.cliId) ||
      !isNonEmptyString(item.folder) ||
      (item.nativeSessionId !== undefined && !isNonEmptyString(item.nativeSessionId)) ||
      !isNonEmptyString(item.localId) ||
      typeof item.interrupted !== 'boolean' ||
      (item.permissionMode !== undefined && !isNonEmptyString(item.permissionMode)) ||
      (item.effort !== undefined && !isNonEmptyString(item.effort)) ||
      (item.model !== undefined && !isNonEmptyString(item.model)) ||
      localIds.has(item.localId)
    ) {
      throw new Error('Invalid conversation layout');
    }
    localIds.add(item.localId);
    sessions.push({
      cliId: item.cliId,
      folder: item.folder,
      ...(item.nativeSessionId !== undefined && { nativeSessionId: item.nativeSessionId }),
      localId: item.localId,
      interrupted: item.interrupted,
      ...(item.permissionMode !== undefined && { permissionMode: item.permissionMode }),
      ...(item.effort !== undefined && { effort: item.effort }),
      ...(item.model !== undefined && { model: item.model }),
    });
  }

  if (value.activeLocalId !== null && !localIds.has(value.activeLocalId)) {
    throw new Error('Invalid conversation layout');
  }
  return {
    sessions,
    activeLocalId: value.activeLocalId,
    onboardingComplete: value.onboardingComplete,
  };
}

/** Stores conversation layout metadata without persisting conversation content. */
export class ConversationLayoutService {
  private pendingWrite: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async load(): Promise<ConversationLayout> {
    let contents: string;
    try {
      contents = await readFile(this.filePath, 'utf8');
    } catch (error) {
      if (isRecord(error) && error.code === 'ENOENT') return emptyLayout();
      throw error;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(contents);
    } catch {
      throw new Error('Invalid conversation layout');
    }
    return validateLayout(parsed);
  }

  async save(layout: ConversationLayout): Promise<void> {
    const validated = validateLayout(layout);
    const operation = this.pendingWrite.then(async () => {
      const temporaryPath = path.join(
        path.dirname(this.filePath),
        `.${path.basename(this.filePath)}.${randomUUID()}.tmp`,
      );
      try {
        await writeFile(temporaryPath, JSON.stringify(validated, null, 2), 'utf8');
        await rename(temporaryPath, this.filePath);
      } catch (error) {
        await rm(temporaryPath, { force: true });
        throw error;
      }
    });
    this.pendingWrite = operation.catch(() => undefined);
    await operation;
  }
}
