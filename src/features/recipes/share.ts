// Android Web Share Target: the manifest sends title, text and url as query parameters on start.
const URL_RE = /https?:\/\/[^\s"<>]+/i

const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' }
const PUNCTUATION = `.,;:!?'’‘“”«»‹›…`

/** Drops the sentence around a link: trailing punctuation, and closing brackets the link never opened. */
function trimLink(url: string): string {
  const count: Record<string, number> = {}
  for (const c of url) count[c] = (count[c] ?? 0) + 1
  let end = url.length
  for (; end > 0; end--) {
    const c = url[end - 1]
    const open = PAIRS[c]
    if (open && count[c] > (count[open] ?? 0)) count[c]--
    else if (!PUNCTUATION.includes(c)) break
  }
  return url.slice(0, end)
}

/** First http(s) link in a text, such as the clipboard; undefined when none. */
export const firstUrl = (text: string): string | undefined => {
  const m = text.match(URL_RE)?.[0]
  return m && trimLink(m)
}

/** Id of the library recipe that was imported from exactly this link; undefined when none. */
export const knownRecipeId = (recipes: { id: string; sourceUrl?: string }[] | undefined, url: string): string | undefined =>
  recipes?.find((r) => r.sourceUrl === url)?.id

/** First http(s) link among the share, url and text parameters; undefined when none. */
export function sharedUrl(search: string): string | undefined {
  const p = new URLSearchParams(search)
  for (const k of ['url', 'text', 'share', 'title']) {
    const link = firstUrl(p.get(k) ?? '')
    if (link) return link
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
