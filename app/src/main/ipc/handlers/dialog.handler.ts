import { BrowserWindow, dialog } from 'electron';
import { IpcChannel } from '@luna/shared';
import type { TrustedOrigins } from '../../security/trusted-origins';
import { handle } from '../registry';

export function registerDialogHandlers(trusted: TrustedOrigins): void {
  handle(IpcChannel.DialogPickFolder, trusted, async () => {
    const parent = BrowserWindow.getFocusedWindow();
    const options = { properties: ['openDirectory' as const] };
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
}
