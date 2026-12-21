// Android Web Share Target: the manifest sends title, text and url as query parameters on start.
const URL_RE = /https?:\/\/[^\s"<>]+/i

/** First http(s) link in a text, such as the clipboard; undefined when none. */
export const firstUrl = (text: string): string | undefined => text.match(URL_RE)?.[0]

/** Id of the library recipe that was imported from exactly this link; undefined when none. */
export const knownRecipeId = (recipes: { id: string; sourceUrl?: string }[] | undefined, url: string): string | undefined =>
  recipes?.find((r) => r.sourceUrl === url)?.id

/** First http(s) link among the share, url and text parameters; undefined when none. */
export function sharedUrl(search: string): string | undefined {
  const p = new URLSearchParams(search)
  for (const k of ['url', 'text', 'share', 'title']) {
    const m = p.get(k)?.match(URL_RE)
    if (m) return m[0]
  }
  return undefined
}

let consumed: string | undefined | null = null

/** Read the shared link once and remove the query from the address bar. */
export function consumeSharedUrl(): string | undefined {
  if (consumed !== null) return consumed
  consumed = typeof location === 'undefined' ? undefined : sharedUrl(location.search)
  const p = typeof location === 'undefined' ? null : new URLSearchParams(location.search)
  if (p && ['share', 'url', 'text', 'title'].some((k) => p.has(k))) history.replaceState(null, '', location.pathname + location.hash)
  return consumed
}

/** Forget the shared link once it has been handled, so reopening the tab does not start it again. */
export function clearSharedUrl(): void {
  consumed = undefined
}
