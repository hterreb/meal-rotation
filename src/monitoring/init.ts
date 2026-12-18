// Sentry error reporting. Off unless VITE_SENTRY_DSN is set at build time (dev and tests need nothing).
// Errors only: no tracing, no session replay, no feedback widget, no personal data (see scrub.ts).
import * as Sentry from '@sentry/react'
import { scrubBreadcrumb, scrubEvent } from './scrub'

// SDK v11 has no sendDefaultPii option; dataCollection replaces it. Everything personal is off.
export const dataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as never[],
  urlQueryParams: false,
  stackFrameVariables: false,
} as const

export function initMonitoring(): void {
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
  })
}
