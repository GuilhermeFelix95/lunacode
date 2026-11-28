/**
 * The project-relative path (forward slashes) a piece of agent text points to, or null when it
 * is not a path inside `cwd`. A trailing `:line` or `:line:col` is dropped.
 */
export function toProjectPath(cwd: string, text: string): string | null {
  const trimmed = text
    .trim()
    .replace(/:\d+(?::\d+)?$/, '')
    .replace(/\\/g, '/');
  const folder = trimmed.length > 1 && trimmed.endsWith('/');
  const raw = folder ? trimmed.slice(0, -1) : trimmed;
  if (!raw || /\s/.test(raw) || raw.includes('://') || raw.includes('*')) return null;
  const root = cwd.replace(/\\/g, '/').replace(/\/+$/, '');
  const absolute = /^[a-zA-Z]:\//.test(raw) || raw.startsWith('/');
  let relative = raw;
  if (absolute) {
    if (!raw.toLowerCase().startsWith(`${root.toLowerCase()}/`)) return null;
    relative = raw.slice(root.length + 1);
  }
  relative = relative.replace(/^\.\//, '');
  if (!relative || relative.split('/').includes('..')) return null;
  const last = relative.split('/').pop() ?? '';
  return /\.\w+$/.test(last) || folder || relative.includes('/') ? relative : null;
}
