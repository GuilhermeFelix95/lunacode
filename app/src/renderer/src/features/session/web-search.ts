export interface SearchLink {
  title: string;
  url: string;
}

export interface SearchResults {
  links: SearchLink[];
  /** What the CLI returned besides the links (the summary the model read). */
  text: string;
}

/** Splits a WebSearch tool output (`Links: [{title,url}…]` followed by text) into links and text. */
export function parseSearchResults(output: string): SearchResults | null {
  const match = /^Links: (\[.*\])\s*$/m.exec(output);
  if (!match?.[1]) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(match[1]);
  } catch {
    return null;
  }
  if (!Array.isArray(raw)) return null;
  const links = raw.flatMap((entry): SearchLink[] => {
    const { title, url } = (entry ?? {}) as Partial<SearchLink>;
    return typeof url === 'string' && /^https:\/\//.test(url)
      ? [{ title: typeof title === 'string' && title ? title : url, url }]
      : [];
  });
  if (links.length === 0) return null;
  const text = output
    .replace(match[0], '')
    .replace(/^Web search results for query:.*$/m, '')
    .trim();
  return { links, text };
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
