import { describe, expect, it } from 'vitest';
import { hostOf, parseSearchResults } from './web-search';

const output = [
  'Web search results for query: "libertadores"',
  '',
  'Links: [{"title":"Final","url":"https://www.example.com/a"},{"title":"Bad","url":"javascript:x"}]',
  '',
  'Palmeiras won 1-0.',
].join('\n');

describe('parseSearchResults', () => {
  it('extracts https links and the remaining text', () => {
    expect(parseSearchResults(output)).toEqual({
      links: [{ title: 'Final', url: 'https://www.example.com/a' }],
      text: 'Palmeiras won 1-0.',
    });
  });

  it('is null without a links line or with invalid JSON', () => {
    expect(parseSearchResults('plain text')).toBeNull();
    expect(parseSearchResults('Links: [oops]')).toBeNull();
  });
});

describe('hostOf', () => {
  it('drops www', () => {
    expect(hostOf('https://www.example.com/a')).toBe('example.com');
  });
});
