# CLAUDE.md

> summary: Meal Chaser (https://meal.chaser.page), a meal-planning app. The app is built and live; the spec and the design doc are the source of truth.
> GitHub: hterreb/meal-rotation (public).

## Sources of truth

- `meal-rotation-product-spec.md`: what the app does. Section numbers (§1–§13) are stable references.
- `meal-rotation-leftovers-feature.md`: leftovers and meal prep. It extends the product spec. Section numbers (§1–§15) are stable references.
- `meal-rotation-weeks-and-history-feature.md`: weeks ahead (forecast and fixed days, no horizon) and history (outcomes, week review, recipe history). It extends the product spec. Section numbers (§1–§15) are stable references.
- `meal-rotation-pantry-symbols-spec.md`: one line-art symbol per pantry item (514 IDs in 21 groups, 18 container forms, marks, drawing rules, pilot-first order of work). It extends the product spec. Section numbers (§1–§10) are stable references. Preview: `meal-rotation-pantry-symbols-preview.png`. Symbols: `src/assets/symbols/<id>.svg`, manifest `symbols.json` (from `node scripts/symbols-manifest.mjs`), checks `src/domain/symbolFiles.test.ts`, contact sheets `node scripts/symbols-sheet.mjs`.
- `meal-rotation-nutrition-feature.md`: nutrition labels (Light, Medium, Rich) and a balanced week (score, six checks, balance in suggestions, balanced order). It extends the product spec. Section numbers (§1–§16) are stable references. Opt-in, off by default. Logic: `src/domain/nutrition.ts`, `src/domain/balance.ts`. Data: `src/domain/nutrition-data/` (`items.json` food groups and unit weights; `cofid.json`, `bls.json`, `usda.json` per-100 g values, loaded lazily). The tables are generated: `scripts/nutrition/<table>.(py|mjs)` reads `scripts/nutrition/<table>-map.json` (catalog id to table code, hand-made) and the download in `scripts/nutrition/sources/` (gitignored). Never type nutrient values by hand.
- `meal-rotation-design-document.html`: how it looks. CSS tokens are in its `:root` (light) and `prefers-color-scheme: dark` blocks. Read it with a script, not whole (about 147 KB).
- If the spec and the design doc disagree, flag the conflict. Do not pick one silently.

## Fixed decisions (from the spec)

- On-device suggestion scoring. AI runs only at import (tags, ingredient links), on a pantry scan, and on a tap on "Match ingredients again" (ingredient links for still unlinked lines; decided 21 December 2026).
- Pantry state is in stock or out. There are no quantities.
- Bring! export is one way only, through the recipe-import deeplink. Do not use the unofficial bring-api.
- Every drag has a tap alternative (WCAG 2.2 SC 2.5.7). Respect reduced motion.
- No account to start. Data lives on the device.
- Platform: installable web app (PWA) first, mobile-first. A native app may follow later.
- No login. All user data stays in browser storage on the device (IndexedDB, not localStorage: recipe pictures exceed its ~5 MB limit).
- Hosting: PWA and backend on Cloudflare. The backend runs as Workers and is stateless.
- No database and no auth. Do not add D1, KV, Durable Objects or a login without asking. Login comes only after the app is polished and feature complete.
- AI: Cloudflare Workers AI binding only, on the free daily allocation (no API keys, no other providers). Every AI endpoint and `/api/bring` sit behind Cloudflare Turnstile and a per-IP rate limit. When the allocation runs out, return a clear error; manual entry always works. Premium AI (paid, with login) is later.
- Accepted risk (decided 19 December 2026, security finding F3): anyone can use up the shared free daily AI allocation by rotating IPs. Turnstile, the per-minute IP limit and the server-side image caps (1600 px, 2.5 MB) make each call cheaper, but there is no daily budget. A per-user budget comes with login.
- Languages: English and German at launch.

## Stack

- Vite + React + TypeScript (strict), npm. No router: five tabs in React state; detail screens open as full-screen sheets.
- Cloudflare: `@cloudflare/vite-plugin` v1 (reads `wrangler.jsonc`; v2 needs `cloudflare.config.ts`, so keep `^1`). One project: static assets plus `worker/index.ts` (plain `fetch`, no framework). The Worker runs first for `/api/*` and `/bring/*`.
- PWA: `vite-plugin-pwa` (generateSW, registerType `prompt`: an update toast asks before reloading; /api/ and /bring/ are outside the SW). Icons are in `public/` (made by `scripts/gen-icons.mjs`).
- Data: IndexedDB through Dexie. Types for spec §10 are in `src/db/types.ts`, the schema in `src/db/db.ts`.
- Drag and drop: `@dnd-kit/core` + `@dnd-kit/sortable`.
- Styling: plain CSS in `src/styles.css`; the design tokens are CSS custom properties (light and dark). The display font is self-hosted from `src/assets/`.
- Workers AI model: `@cf/mistralai/mistral-small-3.1-24b-instruct` (`worker/ai.ts`). Turnstile guards AI endpoints. Rate limits are bindings `AI_LIMITER` and `BRING_LIMITER` in `wrangler.jsonc`. Every AI call goes through the account's `default` AI Gateway (logs off per request); its rate limit, set in the Cloudflare dashboard, is the only cap across all IPs.
- Bring! export: `/api/bring` signs the list (`BRING_SIGNING_KEY`). `/bring/<token>` is a stateless page. Nothing is stored.
- API contract: `src/api/contract.ts` (shared types), `src/api/client.ts` (client).
- Feature folders: `src/features/<tab>/` (week, recipes, pantry, list, settings, onboarding, legal).
- i18n: each feature has its own `i18n.ts`. `src/i18n/` has one spread line per feature.
- Tests: Vitest (`vitest.config.ts`) and Playwright (`e2e/`). Pure domain logic goes in `src/domain/`.

## Conventions

- Per-feature i18n files, one spread line in `src/i18n/`. Add English and German together.
- Pure domain logic goes in `src/domain/` with tests.
- Data access goes in `src/db/`. UI does not call Dexie directly.
- UI goes in `src/features/<tab>/`. Detail screens are full-screen sheet overlays.
- Never add a DB, KV or login without asking.

## Commands

Use Node 24 for every command: `export PATH=/opt/homebrew/opt/node@24/bin:$PATH`. The default Node 23.6 crashes wrangler. The npm scripts except `deploy` select the Homebrew Node 24 themselves. For every other command (npx, wrangler, node scripts), set the PATH first.

- `npm run dev`: dev server
- `npm run build`: typecheck, then build to `dist/`
- `npm run preview`: serve the build locally (Worker included)
- `npm test`: Vitest, one run
- `npm run typecheck`: `tsc -b`
- Deploy only through CI: a push to `main` deploys when `check` and `e2e` pass (job `deploy` in `.github/workflows/ci.yml`, GitHub environment `production`: secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, variable `VITE_SENTRY_DSN`). Do not run `npm run deploy` locally: it ships the local working tree, committed or not.
- Sentry is on: project `ainabler/meal-chaser` (EU, de.sentry.io; IP and data scrubbing on). The public DSN is in `VITE_SENTRY_DSN` in `.env.production` (gitignored, read by `npm run build`; a build without it has Sentry off) and in `SENTRY_DSN` in `wrangler.jsonc` `vars` (Worker). CLI: `npx -y sentry` (local DNS blocks sentry.io; run it with `NODE_OPTIONS="--require <dns-preload>"` that resolves *.sentry.io via 1.1.1.1). Source maps: `@sentry/vite-plugin` (last in `vite.config.ts`) uploads them in the CI deploy job with `SENTRY_AUTH_TOKEN` (GitHub environment `production`, org token `meal-chaser-ci-sourcemaps`). Every build deletes the app and Worker `.map` files; without the token it only deletes them.
