import { app, dialog, type BrowserWindow } from 'electron';

const TEXT = {
  en: {
    message: 'A terminal still has a program running.',
    detail: 'Closing Luna ends it.',
    close: 'Close Luna',
    cancel: 'Cancel',
  },
  pt: {
    message: 'Um terminal ainda tem um programa em execução.',
    detail: 'Fechar o Luna encerra esse programa.',
    close: 'Fechar o Luna',
    cancel: 'Cancelar',
  },
} as const;

/** Asks before closing the window while a terminal still runs something. */
export function guardClose(win: BrowserWindow, hasRunningProcess: () => Promise<boolean>): void {
  let confirmed = false;
  let checking = false;
  win.on('close', (event) => {
    if (confirmed) return;
    event.preventDefault();
    if (checking) return;
    checking = true;
    void hasRunningProcess()
      .then(async (busy) => {
        if (!busy) return true;
        const text = app.getLocale().toLowerCase().startsWith('pt') ? TEXT.pt : TEXT.en;
        const { response } = await dialog.showMessageBox(win, {
          type: 'warning',
          message: text.message,
          detail: text.detail,
          buttons: [text.close, text.cancel],
          defaultId: 1,
          cancelId: 1,
        });
        return response === 0;
      })
      .catch(() => true)
      .then((close) => {
        checking = false;
        if (!close || win.isDestroyed()) return;
        confirmed = true;
        win.close();
      });
  });
}
