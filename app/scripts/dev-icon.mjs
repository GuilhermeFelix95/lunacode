// Gives the dev electron.exe the Luna icon with the DEV sticker, so Task Manager
// and the taskbar stop showing the generic Electron icon. Re-run after reinstalling electron.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rcedit } from 'rcedit';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const electronDir = dirname(
  createRequire(join(root, 'package.json')).resolve('electron/package.json'),
);

await rcedit(join(electronDir, 'dist', 'electron.exe'), {
  icon: join(root, 'resources', 'icon-dev.ico'),
  'version-string': { FileDescription: 'Luna (dev)', ProductName: 'Luna (dev)' },
});
