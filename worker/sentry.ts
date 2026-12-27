// Sentry error reporting for the Worker. Off when the SENTRY_DSN var is empty.
// Reports carry the error class, the stack, the method and the path. Never the query string, headers (except a short
// allowlist), body, client IP, image bytes or recipe text. Error messages are dropped: they may quote user input. An alert
// without an error carries a fixed code as its tag and message.
import type { ErrorEvent } from '@sentry/cloudflare'
import type { Env } from './env'

const HEADER_ALLOWLIST = new Set(['content-type', 'content-length'])

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user
  delete event.extra
  delete event.breadcrumbs
  delete event.server_name
  // Only our own fixed code may name an event; the SDK's message may quote user input.
  const code = event.tags?.code
  if (typeof code === 'string') event.message = code
  else delete event.message
  if (event.request) {
    const { url, method, headers } = event.request
    let path: string | undefined
    try { path = url ? new URL(url).pathname : undefined } catch { path = undefined }
    const safe: Record<string, string> = {}
    for (const [k, v] of Object.entries(headers ?? {})) if (HEADER_ALLOWLIST.has(k.toLowerCase())) safe[k.toLowerCase()] = v
    event.request = { url: path, method, headers: safe }
  }
  for (const ex of event.exception?.values ?? []) {
    ex.value = ''
    for (const f of ex.stacktrace?.frames ?? []) delete f.vars
  }
  return event
}

// SDK v11 has no sendDefaultPii option; dataCollection replaces it. Everything personal is off.
const dataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as never[],
  urlQueryParams: false,
  stackFrameVariables: false,
  databaseQueryData: false,
  queues: false,
} as const

export function sentryOptions(env: Env) {
  return {
    dsn: env.SENTRY_DSN || undefined,
    release: __APP_VERSION__,
    dataCollection,
    beforeSend: scrubEvent,
    beforeBreadcrumb: () => null,
  }
}
