export interface Env {
  AI: Ai
  AI_LIMITER: RateLimit
  BRING_LIMITER: RateLimit
  TURNSTILE_SECRET: string
  BRING_SIGNING_KEY: string
  /** Public Sentry DSN (wrangler.jsonc vars). Empty: error reporting is off. */
  SENTRY_DSN?: string
}
