const CDNS = ['https://cdnjs.cloudflare.com', 'https://cdn.jsdelivr.net', 'https://unpkg.com'];

/**
 * What a visual may load: everything it needs is inline or from these CDNs. No network calls from
 * scripts, no frames, no forms, so a page an agent wrote cannot reach anything else.
 */
export const VISUAL_CSP = [
  "default-src 'none'",
  `script-src 'unsafe-inline' data: blob: ${CDNS.join(' ')}`,
  `style-src 'unsafe-inline' ${CDNS.join(' ')} https://fonts.googleapis.com`,
  `font-src data: ${CDNS.join(' ')} https://fonts.gstatic.com`,
  'img-src data: blob:',
  "connect-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  'media-src data: blob:',
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');
