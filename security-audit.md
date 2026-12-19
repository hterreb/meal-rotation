# Meal Chaser security audit

> summary: Result of the security scans of Meal Chaser on 19 December 2026 (plan item 0.3).
> Two Claude Security scans, GitHub CodeQL, and the CI security job (osv-scanner, zizmor).
> Every finding is fixed or accepted in writing. The only accepted risk is the shared free AI allocation (A1).
> Each row gives the fix commit. Section "Re-scan" says when to scan again.

## Scope

- Repository `hterreb/meal-rotation` at `main`, 19 December 2026: the PWA (`src/`), the Worker (`worker/`), the CI workflows (`.github/`) and the design doc.
- Tools: Claude Security (full-repository scan, then a second scan with patch suggestions), GitHub CodeQL (default setup), osv-scanner (dependencies) and zizmor (workflows) in the CI `security` job.
- Earlier audits on the same day: the accessibility audit (`3d01453`) and the public-repo audit (no secrets in the history; the repo is public).

## Findings

The two Claude Security scans numbered their findings separately. Column "Scan ID" gives both numbers.

| ID | Scan ID | Severity | Finding | Status | Commits |
| --- | --- | --- | --- | --- | --- |
| S1 | scan 1 F1, scan 2 F1 and F3 | Medium | ReDoS: backtracking regular expressions in `worker/extract.ts`. A hostile recipe page could hang the Worker. Scan 2 found a second path: the microdata parser took quadratic time and memory on unclosed tags (78 KB of input used a 4 GB heap) | Fixed | `1caa560` (linear scans, 2 MB adversarial test), `6b30af8` (constant work per token, more ReDoS test cases) |
| S2 | scan 1 F2 | Low | `/api/bring` signed lists without Turnstile (CWE-345): anyone could use the signer | Fixed. `BRING_SIGNING_KEY` rotated in Cloudflare and GitHub | `ef4bf8c`, `2ba32f1` |
| S3 | scan 1 F3, scan 2 F2 | Low | No daily or global cap on AI calls: many IPs can use up the shared free Workers AI allocation | Reduced, then accepted as A1 | `a3932c9` (server image caps: 1600 px long edge, 2.5 MB), `615120e` (all AI calls through AI Gateway `default`; its rate limit is the one cap across all IPs; logs off) |
| S4 | scan 2 F4 | Low | A tag named `constructor` or `__proto__` reached a plain-object lookup and crashed the recipe sheet | Fixed | `976557d` (own keys in `tagLabel`), `a5cd6e6` (`translate()` falls back, `coerceTags` drops inherited names) |

## CodeQL

| Alert | Rule | File | Status |
| --- | --- | --- | --- |
| 1, 2 | `js/xss-through-dom` | `meal-rotation-design-document.html` | Fixed (`ad9d54c`, demo spans use `textContent`) |
| 7, 8 | `js/incomplete-multi-character-sanitization` | `worker/extract.ts` | Fixed (`1caa560`) |
| 3, 4, 5, 6, 9 | `js/xss-through-dom` | `PantryScanSheet.tsx`, `ImportSheets.tsx`, `RecipeDetail.tsx`, `ReviewScreen.tsx` | Dismissed as false positives: the image `src` is always a `blob:` URL from `URL.createObjectURL` |

## CI security job

`9494923` adds the `security` job: osv-scanner checks `package-lock.json`, zizmor checks the workflows. Every action is pinned to a commit SHA, checkout has `persist-credentials: false`, and Dependabot waits 7 days before it proposes an update.

## Accepted risk

**A1, shared free AI allocation (from S3).** Decided 19 December 2026, also recorded in `CLAUDE.md`. Anyone can use up the free daily Workers AI allocation by rotating IPs. Turnstile, the per-minute IP limit (`AI_LIMITER`), the server-side image caps and the AI Gateway rate limit make each call cheaper and slow a drain. There is no per-user daily budget. When the allocation runs out, the API returns a clear error and manual entry still works. The account is on Workers Free, so a drain cannot cause a bill. A per-user budget comes with login (plan item 5.1).

The AI Gateway rate limit is set in the Cloudflare dashboard. Its value is not in the repo.

## Re-scan

Scan again before the beta (plan phase 3), and after any change to `worker/` that adds an endpoint, a parser or an AI call.
