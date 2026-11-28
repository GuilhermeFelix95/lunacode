import { promises as fs } from 'node:fs';
import { protocol } from 'electron';
import { PLUGIN_ASSET_SCHEME } from '@luna/shared';
import { resolvePluginAsset } from '../services/plugin-assets';
import type { PluginService } from '../services/plugin.service';

/** Theme files cannot run or load anything. */
const ASSET_CSP = "default-src 'none'; sandbox";

/**
 * A panel page may run inline scripts and its own declared scripts, and inline style but cannot reach the network, submit forms
 * or nest frames. The frame is also sandboxed without same-origin by the renderer.
 */
const PANEL_CSP = [
  "default-src 'none'",
  `script-src 'unsafe-inline' ${PLUGIN_ASSET_SCHEME}:`,
  `style-src 'unsafe-inline' ${PLUGIN_ASSET_SCHEME}:`,
  `img-src data: ${PLUGIN_ASSET_SCHEME}:`,
  `font-src data: ${PLUGIN_ASSET_SCHEME}:`,
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
].join('; ');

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
    const asset = await resolvePluginAsset(
      plugins.pluginsDir,
      request.url,
      (id) => plugins.isActive(id),
      (id, path) => plugins.isPanelFile(id, path),
    );
    if (!asset) return new Response(null, { status: 404 });
    try {
      return new Response(new Uint8Array(await fs.readFile(asset.file)), {
        headers: {
          'content-type': asset.contentType,
          'x-content-type-options': 'nosniff',
          'access-control-allow-origin': '*',
          'content-security-policy': asset.panel ? PANEL_CSP : ASSET_CSP,
        },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}
