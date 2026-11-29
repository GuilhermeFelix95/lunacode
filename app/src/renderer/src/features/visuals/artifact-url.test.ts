import { describe, expect, it } from 'vitest';
import { artifactUrl } from './artifact-url';

describe('artifactUrl', () => {
  it('finds a Claude Artifact link in a tool result', () => {
    expect(artifactUrl('Published: https://claude.ai/artifact/abc-123_X. Done')).toBe(
      'https://claude.ai/artifact/abc-123_X',
    );
    expect(artifactUrl('see https://claude.ai/code/artifact/0f1e2d3c)')).toBe(
      'https://claude.ai/code/artifact/0f1e2d3c',
    );
  });

  it('ignores other links and plain text', () => {
    expect(artifactUrl('https://claude.ai/chat/abc')).toBeNull();
    expect(artifactUrl('https://example.com/artifact/abc')).toBeNull();
    expect(artifactUrl('nothing here')).toBeNull();
  });
});
