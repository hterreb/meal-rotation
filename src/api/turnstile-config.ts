// Public Turnstile site key (not a secret). Production widget covers meal.chaser.page and localhost.
// In dev (Vite) Cloudflare's always-pass test key is used; the Worker gets the matching test secret from .dev.vars.
export const TURNSTILE_SITE_KEY = import.meta.env.DEV
  ? '1x00000000000000000000AA'
  : '0x4AAAAAAG2ogriG5xOuTC5c'
