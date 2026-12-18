# CLAUDE.md

> summary: Meal Rotation, a meal-planning app in the design phase. No code yet: the spec and the design doc are the source of truth.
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

## Open before build

- Framework and stack are not chosen. Ask before scaffolding.
