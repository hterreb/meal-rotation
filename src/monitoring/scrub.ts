// Removes personal data from Sentry events and breadcrumbs before they leave the device.
// Pure functions: no Sentry runtime import, so they are unit-tested without the SDK.
import type { Breadcrumb, ErrorEvent, Event } from '@sentry/react'

// Share-target links carry the user's own URL in the query string. A URL keeps scheme, host and path only.
const URL_TAIL = /(https?:\/\/[^\s?#"'<>]*)[?#][^\s"'<>]*/gi
// Only these breadcrumb categories survive. Clicks, inputs and console lines can hold recipe or list text.
const KEEP_CATEGORIES = new Set(['fetch', 'xhr', 'navigation'])

/** Drops the query string and fragment from every URL inside a string. */
export const stripUrlTail = (value: string): string => value.replace(URL_TAIL, '$1')

const stripOne = (url: string): string => stripUrlTail(url).replace(/[?#].*$/, '')

export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  if (!crumb.category || !KEEP_CATEGORIES.has(crumb.category)) return null
  const d = (crumb.data ?? {}) as Record<string, unknown>
  const data: Record<string, unknown> = {}
  // Keep method, status and the URL without its query. Drop bodies, headers and everything else.
  if (typeof d.method === 'string') data.method = d.method
  if (typeof d.status_code === 'number') data.status_code = d.status_code
  for (const k of ['url', 'from', 'to'] as const) if (typeof d[k] === 'string') data[k] = stripOne(d[k] as string)
  return { category: crumb.category, type: crumb.type, level: crumb.level, timestamp: crumb.timestamp, data }
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user
  delete event.extra
  delete event.server_name
  if (event.request) {
    event.request = { url: event.request.url ? stripOne(event.request.url) : undefined, method: event.request.method }
  }
  if (event.message) event.message = stripUrlTail(event.message)
  if (event.transaction) event.transaction = stripOne(event.transaction)
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb).filter((b): b is Breadcrumb => b !== null)
  }
  if (event.tags) delete event.tags.url
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = stripUrlTail(ex.value)
    // Frame filenames are script URLs. Frame vars (local variable values) can hold recipe text.
    for (const f of ex.stacktrace?.frames ?? []) {
      if (f.filename) f.filename = stripOne(f.filename)
      delete f.vars
    }
  }
  return event
}

/** Feedback events skip beforeSend. Same scrub; the user's own message and email stay, the page URL loses its query. */
export function scrubFeedback(event: Event): Event {
  scrubEvent(event as ErrorEvent)
  const fb = event.contexts?.feedback as { url?: string } | undefined
  if (fb?.url) fb.url = stripOne(fb.url)
  return event
}
