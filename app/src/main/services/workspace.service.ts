import { mkdir } from 'node:fs/promises';
import path from 'node:path';

/** Luna's own empty working folder, used when the user has not picked a project. */
export class WorkspaceService {
  constructor(private readonly documentsDir: string) {}

  /** Creates the folder on first use and returns its path. */
  async defaultFolder(): Promise<string> {
    const folder = path.join(this.documentsDir, 'Luna Workspace');
    await mkdir(folder, { recursive: true });
    return folder;
  }
}
