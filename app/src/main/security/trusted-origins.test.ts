import { describe, expect, it } from 'vitest';
import { createTrustedOrigins } from './trusted-origins';

describe('createTrustedOrigins', () => {
  it('trusts only the dev server origin in development', () => {
    const t = createTrustedOrigins({ devServerUrl: 'http://localhost:5173' });
    expect(t.isTrusted('http://localhost:5173/index.html')).toBe(true);
    expect(t.isTrusted('https://evil.example')).toBe(false);
    expect(t.isTrusted('file:///C:/app/index.html')).toBe(false);
  });

  it('trusts only file URLs in production', () => {
    const t = createTrustedOrigins({});
    expect(t.isTrusted('file:///C:/app/index.html')).toBe(true);
    expect(t.isTrusted('https://evil.example')).toBe(false);
  });

  it('rejects malformed URLs', () => {
    expect(createTrustedOrigins({}).isTrusted('not a url')).toBe(false);
  });
});
