// Search text in the clients list (?q=) can be a client's name, so it never leaves the browser.
const URL_KEYS = ['$current_url', '$referrer', '$pathname', '$prev_pageview_pathname'] as const;

/** The URL with the `q` value replaced; anything that is not a URL is returned unchanged. */
export function stripSearch(value: string): string {
  if (!value.includes('q=')) return value;
  try {
    const url = new URL(value);
    if (!url.searchParams.has('q')) return value;
    url.searchParams.set('q', 'oculto');
    return url.toString();
  } catch {
    return value;
  }
}

/** Applies stripSearch to the URL properties of an event, in place. */
export function sanitizeProperties(properties: Record<string, unknown>): void {
  for (const key of URL_KEYS) {
    const value = properties[key];
    if (typeof value === 'string') properties[key] = stripSearch(value);
  }
}
