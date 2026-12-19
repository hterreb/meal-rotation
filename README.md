# Meal Chaser

> summary: Meal Chaser is a mobile-first PWA that pins favourite recipes to weekdays, rotates them week by week,
> checks the plan against the pantry and sends missing items to Bring!. This file covers the stack, architecture,
> folder map, commands, secrets (names only), CI and decisions. Live: https://meal.chaser.page. Repo: hterreb/meal-rotation.

## What the app does

- Stores favourite recipes. Add them by hand, from a URL or from a picture.
- Rotates recipes through the weekdays, with swap, shuffle, skip and drag and drop (every drag has a tap alternative).
- Tracks the pantry as in stock or out. A photo scan can fill it.
- Suggests recipes for free days (on-device scoring) and shows how much of each recipe is at home.
- Builds the shopping list (week minus pantry) and sends it to Bring!.

English and German. No account. Data stays on the device.

## Tech stack

- Vite 8, React 19, TypeScript (strict), npm. No router: five tabs in React state.
- Dexie 4 on IndexedDB. `@dnd-kit` for drag and drop. Plain CSS tokens (light and dark).
- PWA: `vite-plugin-pwa` (generateSW, registerType `prompt`: an update toast asks before reloading; /api/ and /bring/ are outside the SW).
- Backend: one Cloudflare Worker (`worker/index.ts`, plain `fetch`) with static assets, through `@cloudflare/vite-plugin` v1 and `wrangler.jsonc`.
- Workers AI model `@cf/mistralai/mistral-small-3.1-24b-instruct`. Cloudflare Turnstile. Rate-limit bindings.
- Sentry (`@sentry/react`, `@sentry/cloudflare`). Tests: Vitest, Playwright.

## Architecture

- The client owns all user data in IndexedDB (`src/db`). Nothing is sent to a server except import, scan, tag and export requests.
- The Worker serves the assets. It runs first for `/api/*` and `/bring/*`.
- `/api/import/url`, `/api/import/picture`, `/api/tags`, `/api/link`, `/api/scan` call Workers AI.
- Each AI endpoint needs a Turnstile token and passes a per-IP rate limit (`AI_LIMITER`).
- `/api/bring` signs the list into a token (`BRING_SIGNING_KEY`). It needs a Turnstile token and passes a per-IP rate limit (`BRING_LIMITER`).
- `/bring/<token>` serves a stateless page that Bring! reads as a recipe import. The Worker stores nothing.
- `/api/health` returns `{ ok: true }`.
- The request and response types are in `src/api/contract.ts`. The client is `src/api/client.ts`.
- There is no database and no login.

## Folder map

- `worker/`: Worker code (`index.ts` routes, `ai.ts`, `bring.ts`, `extract.ts`, `sentry.ts`, tests).
- `src/api/`: API contract, client, Turnstile.
- `src/db/`: Dexie schema, types and data access.
- `src/domain/`: pure logic (rotation, suggestions, matching, shopping list, units) with tests.
- `src/features/<tab>/`: UI per feature (`week`, `recipes`, `pantry`, `list`, `settings`, `onboarding`, `legal`), each with its own `i18n.ts`.
- `src/components/`: shared UI (tab bar, header, cards, sheets).
- `src/i18n/`: i18n core, `en.ts`, `de.ts`.
- `src/config/`, `src/monitoring/`, `src/dev/`: app config, Sentry setup, seed data.
- `e2e/`: Playwright specs. `scripts/`: icon generator, Bring! link check. `public/`: icons and headers.
- `.github/`: CI, daily Bring! check, Dependabot.

## Commands

Use Node 24: `export PATH=/opt/homebrew/opt/node@24/bin:$PATH`. Node 23 crashes wrangler.

- `npm run dev`: dev server (Worker included).
- `npm run build`: typecheck, then build to `dist/`.
- `npm test`: Vitest. `npm run typecheck`: `tsc -b`.
- `npm run e2e`: Playwright.
- `npm run deploy`: build, then `wrangler deploy` (needs a Cloudflare login).

## Secrets and config

Names only. Never commit values.

- `TURNSTILE_SECRET`, `BRING_SIGNING_KEY`: Worker secrets (`wrangler secret put`). For local work, put them in `.dev.vars`.
- `SENTRY_DSN`: Worker var in `wrangler.jsonc`. `VITE_SENTRY_DSN`: build-time variable for the client. Empty means off.
- The Turnstile site key is public (`src/api/turnstile-config.ts`).

## CI

- `ci.yml`: typecheck, test and build on push and pull request to `main`. The e2e job does not block yet.
- `bring-check.yml`: runs `scripts/check-bring.mjs` every day at 06:17 UTC. On failure it opens or updates a GitHub issue.
- Dependabot updates npm weekly. `@cloudflare/vite-plugin` stays on `^1`.

## Decisions

Fixed decisions are in spec §13 (`meal-rotation-product-spec.md`) and in `CLAUDE.md`. The design document is `meal-rotation-design-document.html`.

## Later

Spec §3 lists the Later items: per-day servings, household sharing, reminders, more meal slots, rotation nudges, new recipe recommendations, two-way Bring! sync and premium AI (with login).
