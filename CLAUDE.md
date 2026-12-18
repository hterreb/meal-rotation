# CLAUDE.md

> summary: Meal Chaser (https://meal.chaser.page), a meal-planning app. The scaffold (T1) exists; the spec and the design doc are the source of truth.
> GitHub: hterreb/meal-rotation (private).

## Sources of truth

- `meal-rotation-product-spec.md`: what the app does. Section numbers (§1–§13) are stable references.
- `meal-rotation-design-document.html`: how it looks. CSS tokens are in its `:root` (light) and `prefers-color-scheme: dark` blocks. Read it with a script, not whole (about 147 KB).
- If the spec and the design doc disagree, flag the conflict. Do not pick one silently.

## Fixed decisions (from the spec)

- On-device suggestion scoring. AI runs only at import (tags, ingredient links) and on a pantry scan.
- Pantry state is in stock or out. There are no quantities.
- Bring! export is one way only, through the recipe-import deeplink. Do not use the unofficial bring-api.
- Every drag has a tap alternative (WCAG 2.2 SC 2.5.7). Respect reduced motion.
- No account to start. Data lives on the device.
- Platform: installable web app (PWA) first, mobile-first. A native app may follow later.
- No login. All user data stays in browser storage on the device (IndexedDB, not localStorage: recipe pictures exceed its ~5 MB limit).
- Hosting: PWA and backend on Cloudflare. The backend runs as Workers and is stateless.
- No database and no auth. Do not add D1, KV, Durable Objects or a login without asking. Login comes only after the app is polished and feature complete.
- AI: Cloudflare Workers AI binding only, on the free daily allocation (no API keys, no other providers). Every AI endpoint sits behind Cloudflare Turnstile and a per-IP rate limit. When the allocation runs out, return a clear error; manual entry always works. Premium AI (paid, with login) is later.
- Languages: English and German at launch.

## Stack

- Vite + React + TypeScript (strict), npm. No router: four tabs in React state; detail screens open as full-screen sheets.
- Cloudflare: `@cloudflare/vite-plugin` v1 (reads `wrangler.jsonc`; v2 needs `cloudflare.config.ts`, so keep `^1`). One project: static assets plus `worker/index.ts` (plain `fetch`, no framework). The Worker runs first for `/api/*` and `/bring/*`.
- PWA: `vite-plugin-pwa` (generateSW, autoUpdate). Icons are in `public/` (made by `scripts/gen-icons.mjs`).
- Data: IndexedDB through Dexie. Types for spec §10 are in `src/db/types.ts`, the schema in `src/db/db.ts`.
- Drag and drop: `@dnd-kit/core` + `@dnd-kit/sortable`.
- Styling: plain CSS in `src/styles.css`; the design tokens are CSS custom properties (light and dark). The display font is self-hosted from `src/assets/`.
- Tests: Vitest (`vitest.config.ts`). Pure domain logic goes in `src/domain/`.

## Commands

Use Node 24 for every command: `export PATH=/opt/homebrew/opt/node@24/bin:$PATH`. The default Node 23.6 crashes wrangler.

- `npm run dev`: dev server
- `npm run build`: typecheck, then build to `dist/`
- `npm run preview`: serve the build locally (Worker included)
- `npm test`: Vitest, one run
- `npm run typecheck`: `tsc -b`
- `npm run deploy`: build, then `wrangler deploy` (needs a Cloudflare login)
