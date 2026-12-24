// Sentry error reporting. Off unless VITE_SENTRY_DSN is set at build time (dev and tests need nothing).
// Errors and user feedback: no tracing, no session replay, no personal data (see scrub.ts).
// The feedback form loads on first use from Settings (feedback.ts).
import * as Sentry from '@sentry/react'
import { scrubBreadcrumb, scrubEvent, scrubFeedback } from './scrub'

// SDK v11 has no sendDefaultPii option; dataCollection replaces it. Everything personal is off.
export const dataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as never[],
  urlQueryParams: false,
  stackFrameVariables: false,
} as const

/** `overrides` is for tests (a fake transport). */
export function initMonitoring(overrides?: Sentry.BrowserOptions): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN
  if (!dsn) return
  Sentry.init({
    dsn,
    release: __APP_VERSION__,
    environment: import.meta.env.MODE,
    dataCollection,
    maxBreadcrumbs: 20,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
    // BrowserSession sends a session envelope on every start; the privacy text says nothing is sent without an error.
    integrations: (defaults) => defaults.filter((i) => i.name !== 'BrowserSession'),
    ...overrides,
  })
  // beforeSend runs for error events only; feedback events take this path.
  Sentry.addEventProcessor((event) => (event.type === 'feedback' ? scrubFeedback(event) : event))
}
