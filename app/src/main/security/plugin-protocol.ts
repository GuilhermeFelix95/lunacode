import { promises as fs } from 'node:fs';
import { protocol } from 'electron';
import { PLUGIN_ASSET_SCHEME } from '@luna/shared';
import { resolvePluginAsset } from '../services/plugin-assets';
import type { PluginService } from '../services/plugin.service';

/** Must run before the app is ready. */
export function registerPluginScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: PLUGIN_ASSET_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
    },
  ]);
}

/** Serves theme files (CSS, images, fonts) of enabled plugins; nothing else leaves their folder. */
export function handlePluginScheme(plugins: PluginService): void {
  protocol.handle(PLUGIN_ASSET_SCHEME, async (request) => {
    const asset = await resolvePluginAsset(plugins.pluginsDir, request.url, (id) =>
      plugins.isActive(id),
    );
    if (!asset) return new Response(null, { status: 404 });
    try {
      return new Response(new Uint8Array(await fs.readFile(asset.file)), {
        headers: {
          'content-type': asset.contentType,
          'x-content-type-options': 'nosniff',
          'access-control-allow-origin': '*',
          'content-security-policy': "default-src 'none'; sandbox",
        },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}
