# Meal Chaser project plan

> summary: Project plan for Meal Chaser (https://meal.chaser.page) from 19 December 2026 to the post-beta phases.
> It lists the status, the work packages per phase, the style-audit fixes from `audit.md`, the open decisions and the dependencies.
> The spec (`meal-rotation-product-spec.md`) defines the features. The design doc defines the look. This file defines the order of the work.
> Sizes: S = under half a day, M = 1 to 2 days, L = more than 2 days.

## Status on 19 December 2026

- All 15 MVP features of spec §3 are built and deployed to meal.chaser.page.
- Leftovers and meal prep (`meal-rotation-leftovers-feature.md`) are built and deployed (`f58a065` to `360b5e4`). The legal review feedback is applied (`0d621f6`, `459d699`, `aae2132`): disclaimer, Strict/Normal/Relaxed fridge profiles with Normal as the default, and the user's own date counts for planning.
- The legal contact address is hello@meal.chaser.page (`723afda`).
- Deploys go through CI only: a push to `main` deploys when `check` and `e2e` pass (`bfd7fa0`).
- Tests: 389 Vitest tests (unit and integration), 94 Playwright tests (with axe WCAG 2.2 AA checks and a 200% text test).
- Done audits: accessibility audit (fixes in `3d01453`), public-repo audit (no secrets, repo is public), `audit.md` parts 1 and 2 (fixes below), security scans (`security-audit.md`).
- Spec v0.6 and design doc 0.2 follow the decisions of 19 December 2026 (`508c144`).

## Progress on 19 December 2026

Done: phase 0 and phase 1 (0.1 to 0.3, 1.1 to 1.25).

| Item | Commit | Note |
| --- | --- | --- |
| 1.1, 1.3 to 1.7, 1.9, 1.12, 1.14 to 1.16, 1.19, 1.20 | `b1f83e2` | 1.1 covers form fields only. Pantry tiles and empty-day outlines keep `--rule`: text identifies them, and in the design doc a dashed Pencil outline means "suggested" |
| 1.13, 1.17, 1.18, 1.25 | `e8bcf0f` | Back closes the topmost sheet; new error code `ai_busy` |
| 1.2 | `823859a`, `739318e` | 12 aisle icons and a fish icon; meat is a drumstick |
| 1.10 | `fd4d353`, `e26342f`, `6f0cdd4` | rem type relative to a 17px root, iOS `-apple-system-body`; magnets, icons and `--tap-min` stay px. Follow-up: only Send to Bring! stays pinned on the List (10% of the screen at 200% text, checked in e2e); card titles hyphenate long words |
| 1.11 | `1e2f69f` | Shared `SheetHeader` with a leading Close. No sheet needs a trailing Done (all save in their footer). The menu action sheet keeps Cancel at the bottom |
| 1.21 | `e4b956f` | `prefers-contrast: more` sets Pencil to 7:1 or more and stronger Wash fills. `--rule` stays: it is also a fill behind Ink text. In the design doc too |
| 1.22 | `e26342f` | With no line ticked, the shop-done button reads "Mark all as bought". Spec §6 updated |
| 1.23 | `ce40b71` | Step 1 has one practice magnet and day card, by tap or keyboard. Saves nothing |
| 1.24 | `508c144` | Spec updated |
| 0.3 | `978b5c1` | `security-audit.md`: 4 findings fixed or accepted (A1, shared AI allocation), CodeQL triaged |
| 2.8 | none | Checked against the official Bring! Import developer guide: `url`, `source=web`, `baseQuantity` and `requestedQuantity` match `worker/bring.ts`. The page has the required JSON-LD fields. No change |
| 2.9 | none | No app named Meal Chaser or MealChaser in the App Store or Google Play (by script), and no trademark for the name in TMview (by hand). Search record, not legal advice |
| 2.10 | `ecbe4ba` | Org token `meal-chaser-ci-sourcemaps` in the GitHub environment `production`. Test error MEAL-CHASER-2 showed source lines (`src/domain/rotation.ts:22`), then resolved |
| 2.4 | none | 39 of 40 real links (20 EN, 20 DE) import with no ingredient edits: 98% (target 85%). With schema.org data 30 of 30; AI path 9 of 10. Run on a local Worker against Workers AI, 20 December 2026 |
| 2.5 | none | 20 free pictures: modern sources 9 of 13 = 69% (target 70%; EN print 5/5, EN handwriting 1/2, screenshots 3/6). Historic German (Fraktur, Kurrent) 0 of 7, 6 of them flagged low confidence. Section headings stay as groups, not ingredient lines (20 Dec 2026). Re-measured with groups on 21 Dec 2026: modern 9 of 13 again (EN print 5/5, EN handwriting 0/2, screenshots 4/6). The cake with headings now passes; one handwritten picture changes result from run to run. Open: two German web screenshots bring in prose lines or sub-items as ingredients |
| 2.6 | none | 30 free fridge, pantry and counter photos: precision of pre-selected items 60% (target 90%), recall 58%, median 3.8 s (6 of 30 over 15 s). The AI adds typical staples that are not in the photo. An evidence prompt did not help (59%). Since 20 Dec 2026 nothing is pre-selected. Model test 21 Dec 2026 (same 25 photos): Llama 4 Scout alone 60%, no gain. Mistral finds plus a Clef-2 yes/no check of each find: 95% at confidence 0.75 (98% at 0.9), recall 48% against 55% (Mistral alone), about 1 s and 50 neurons more per scan. Moondream 3.1 gave empty answers (not measured, dropped). Decided 27 Dec 2026: the Clef-2 check comes after the beta (D12, item 4.9) |
| 2.13 | `8bd2233` | Leftovers is the fifth tab. Tab labels stop at 14 px so five fit at 375 px and 200% text (kept, 20 December 2026) |
| 2.12 | `7aecb3a` | Limits per profile set 20 December 2026 (spec v0.3 §6): rice 1/1/3 days, thawed 1/2/3 days, freezer 2/3/4 months (Strict/Normal/Relaxed). Settings shows the chosen profile's limits; leftovers store the rice flag and freezer months |

Decided: `--pencil` is `#5A6474`. The design doc follows the code (`e4b956f`).

Dependabot PRs #3 to #6 (checkout v7, setup-node v7, upload-artifact v7, cache v6) are merged.

## Phase 0: Stabilize

Goal: CI is green and the working tree is clean.

| # | Work package | Size | Done when |
| --- | --- | --- | --- |
| 0.1 | Done (`cc9c86a`). Commit the tray button change (`Tray.tsx`, `week/i18n.ts`) and the e2e specs that use the new name. Then remove the old name from the test selector (`8811142`) | S | CI stays green |
| 0.2 | Done (`9494923`, `cc9c86a`). Commit the CI hardening and the axe-core e2e test | S | The `security` job and journey 11 pass in CI |
| 0.3 | Done (`978b5c1`). Finish the security scans. Record the result in a `security-audit.md` with a greppable summary | M | Each finding is fixed or accepted in writing |

## Phase 1: UI/UX audit fixes (`audit.md`)

### Part 1: style

Goal: the UI follows the design doc and the rules of ui-ux-pro-max and Taste Skill that apply to an app. `audit.md` has the detail for each item. The numbers in column 2 are the finding numbers in `audit.md`.

| # | Audit finding | Work | Size | Depends on |
| --- | --- | --- | --- | --- |
| 1.1 | 1. Input borders and tile edges have too little contrast (medium) | Use `--pencil` (D6) for the borders of `.r-input`, `.ls-input`, `.p-search input` and `.field select` (5.25:1 light, 8.42:1 dark; today `--rule` gives 1.25:1 to 1.66:1). The design doc agrees: its field mockup (`.a-field-value`) has a `--pencil` border. Part 2 adds the pantry tiles and the dashed free-day outlines | S | none |
| 1.2 | 2. Emoji pantry icons | Replace the emoji with one-color line SVG icons in Ink, one per aisle (about 12, style of `src/components/icons.tsx`), in the Pantry tab and the pantry check (`ShopThisWeek.tsx`). `src/domain/itemIcon.ts` maps items to aisles only (D1) | M | none |
| 1.3 | 3. Hero picture layout shift | Add `aspect-ratio: 16/9` to `.r-hero` | S | none |
| 1.4 | 4. Uppercase group headings | Give `.p-group h2` the `.ls-group` style (600 13px, sentence case) | S | none |
| 1.5 | 5. Two chip styles | Remove `.tag-chip`. Use `.r-tag` in `RecipeCard.tsx` | S | none |
| 1.6 | 6. Fixed colors with no dark value | Add `--shadow-magnet` and `--scrim` tokens with light and dark values. Use them in `.magnet`, `.r-magnet`, `.menu-scrim` and `.r-scrim` | S | none |
| 1.7 | 7. 10px text on `.magnet--xs` | Use 12px text, or one letter, at the `xs` size. The tray uses it (`Tray.tsx:36`). Do not remove the rule | S | none |
| 1.8 | 8. No z-index scale | No change now. Add z-index tokens only if an overlap bug occurs | none | none |
| 1.9 | 9. Hairline rows | Replace the 1px row lines with space or a quiet `--wash` fill in `list.css`, `pantry.css`, `recipes.css` and `week.css`. Update the design doc first (decided 19 December 2026) | M | none |

### Part 2: Apple HIG review and journey map

| # | Audit finding | Work | Size | Depends on |
| --- | --- | --- | --- | --- |
| 1.10 | 10. Text does not scale (audit: critical) | Type tokens in rem with unitless line heights, fixed heights to `min-height`, day-card titles on two lines, a 200% text test in `e2e/11-accessibility.spec.ts`. See the notes below the table | M | none |
| 1.11 | 11. Four ways to close a sheet | One shared sheet header: leading X "Close", title, trailing "Done" only where a save happens. Use it in the five sheet headers | M | none |
| 1.12 | 12. Privacy and Imprint look like primary buttons | `.btn.legal-link`, or list rows with a chevron | S | none |
| 1.13 | 13. Android Back closes the app | `history.pushState` when a sheet opens; close the topmost sheet on `popstate` (`src/components/sheetStack.ts`) | S | none |
| 1.14 | 14. Suggestions switch looks like a checkbox | Style the `role="switch"` input as a switch (track and thumb, edge at 3:1 or more) | S | none |
| 1.15 | 15. Two controls under 44px | `.update-toast button` and `.r-thumb-x` to 44px (hit area with `::after`) | S | none |
| 1.16 | 16. Settings icon looks like a sun | Gear or sliders icon, stroke 1.75 | S | none |
| 1.17 | 17. Bring! hand-off messages | Own message for a network failure; a link back to the app on the expired page (`worker/bring.ts`) | S | none |
| 1.18 | 18. AI error messages | Own error code for a temporary capacity error; report `ai_quota_exhausted` to Sentry with no user data. Optional: check the cache before the rate limit | S | none |
| 1.19 | 20. Undefined `--space-5` | Use `--space-6` in `legal.css:4`, or add `--space-5: 20px` | S | none |
| 1.20 | 21. Empty "Install app" section | Show the section only when it has content; give the storage notice one next step | S | none |
| 1.21 | 19. No high-contrast variant | `@media (prefers-contrast: more)` block. Optional polish | S | none |
| 1.22 | 22. "Shop done" after Bring! | Add "Mark all as bought" to the shop-done flow: it ticks every open line and restocks the pantry (decided 19 December 2026) | S | none |
| 1.23 | 23. Thin first onboarding step | One live magnet or day card on step 1. Optional | S | none |
| 1.24 | Conflicts 5 to 9 | Update the spec to the code (D7): §7 linking at save for unmatched lines only; §10 outcomes `skipped` and `swapped`; §6 Skip in onboarding leaves the pantry empty, the Pantry tab offers the staples; §5 share into the app is Android only, iOS uses the paste button; §8 the list always stays usable, the app cannot detect a missing Bring! | S | none |
| 1.25 | Conflict 9, message | Do with 1.17: a network failure must not say "Is it installed?" | S | 1.17 |

Notes on 1.10:

- Severity: the audit calls it critical. Browser zoom still works (the audit says so), and WCAG 1.4.4 accepts zoom. The real gap is the design-doc rule "layouts hold up to 200% text, day cards wrap to two lines", and day-card titles that are cut at 100% today. Treat it as high.
- iOS: rem units follow the browser font-size setting (desktop browsers). On iOS, Safari does not apply Dynamic Type to web pages unless the root font is `-apple-system-body`. To follow the iOS text size, set `html { font: -apple-system-body }` and keep 17px as the fallback. Check this on a device (item 2.1).

Check after phase 1: light and dark screenshots of the four tabs, and the axe-core e2e test passes. Items 1.1 and 1.3 to 1.7 change about 15 lines of CSS and one TSX file.

## Phase 2: Beta readiness

Goal: the app is tested on real devices and the acceptance targets can be measured.

| # | Work package | Size | Done when |
| --- | --- | --- | --- |
| 2.1 | Device test on iPhone (installed PWA): share a page into the app, camera capture, drag on touch, offline, and the move of all data to a second phone with a backup file (Settings, Backup). Also the runtime checks from `audit.md`: 375px width, landscape, largest system text size, dark mode on screen, VoiceOver and TalkBack, drag and haptics, press feedback, recipe list with many pictures | M | Spec §13 platform item has a test note; bugs are filed |
| 2.2 | Device test on Android (same checks) | S | Same as 2.1 |
| 2.3 | Real AI test: URL import without schema.org data, picture import (printed page, screenshot, handwriting), pantry scan | M | Each path works on production with the Workers AI free allocation |
| 2.4 | Test set for URL import: about 40 real recipe links (EN and DE) | M | The rate of imports with no ingredient edits is measured against 85% |
| 2.5 | Test set for picture import: about 20 pictures | M | The rate is measured against 70% |
| 2.6 | Test set for pantry scan: 100 real pantry and fridge photos (start with 30) | L | Precision of pre-selected items is measured against 90%; scan time against 15 s |
| 2.7 | Beta metrics on the device (D2): count the events of spec §11 in IndexedDB; a "Send beta report" action shares a summary with no personal data; update the privacy text | M | Each metric of spec §11 can be read from the reports |
| 2.8 | Verify the Bring! deeplink parameters against the Bring! developer guide | S | Spec §13 item is ticked |
| 2.9 | Name check: app stores and trademark registers for "Meal Chaser" | S | Spec §13 name item has the result |
| 2.10 | Optional: Sentry source-map upload (steps in `CLAUDE.md`) | S | Stack traces in Sentry show source lines |
| 2.12 | Leftovers: rice, thawed and freezer limits per profile (D11). Source each value for Strict (UK), Normal (Germany, Switzerland) and Relaxed (United States); update spec section 6 and `src/domain/leftovers.ts` | M | Each profile shows its own limits and sources; tests cover each |
| 2.13 | Leftovers: a tab of its own (D11). Leftovers leave the Pantry view switch and stay in the tray | M | Five tabs fit at 375 px and 200% text; e2e journey 12 passes |
| 2.11 | Weeks ahead and history (`meal-rotation-weeks-and-history-feature.md`): forecast weeks, fixed days, past weeks, week review. A parallel session builds it | L | Shipped before the beta with the decisions of D10 |

## Phase 3: Beta

Goal: real households use the app for 4 weeks. The data tunes the suggestions and closes the open questions.

| # | Work package | Size | Done when |
| --- | --- | --- | --- |
| 3.1 | Recruit 5 to 10 households (one to four people, Bring! users) | S | Testers have the app installed |
| 3.2 | First-run test with 5 new users: plan a day by drag without a hint | S | Result against the target "4 of 5" (spec §4) |
| 3.3 | Tune the suggestion weights (`src/domain/suggest.ts`) with beta data | M | Acceptance rate measured against 40% |
| 3.4 | Close the open questions of spec §13 with beta data: tray vs Recipes tab, smart rotation order, scan at launch, new recipe recommendations (D5) | S | Each question is ticked or has a new default |
| 3.5 | Fix the beta bugs | L | No open bug that loses data or blocks the weekly flow |

## Phase 4: Later features without login

These features stay inside the rule "no database, no login". Order: smallest change to the data model first.

| # | Feature (spec §3) | Size | Note |
| --- | --- | --- | --- |
| 4.1 | Per-day servings | M | Scales one day's recipe. The shopping list uses the scaled amounts |
| 4.2 | Rotation nudges | M | Uses the stored swaps and skips. Proposes a rotation change; never changes it without a tap |
| 4.3 | Lunch and breakfast slots | L | Changes `WeekPlan` from one meal to several meals per day. Needs a Dexie schema version |
| 4.5 | New recipe recommendations | L | Out of v1 (D5). Decide with beta data, in phase 3 |
| 4.6 | Nutrition labels and a balanced week (`meal-rotation-nutrition-feature.md`) | L | Built 20 December 2026, opt-in and off by default. No schema version: new fields on `Recipe` and `Settings`. Expert review and the dark-mode check on a real phone: done 21 December 2026. Before release: legal review of label and suggestion copy (§14). The §4 accuracy test on 50 recipes (25 EN, 25 DE, `scripts/eval/README.md`): on 24 December 2026, 92% got a label (target 85% met) and 38% were within 15% of the page's energy value (target 80% not met; median error 27%). After the parser, catalog and link fixes of 27 December 2026: 98% labelled, 62% within 15%, median error 9%. 4 of the 50 pages state a value their own ingredients cannot give (audit 27 December 2026); without them, 67% are within 15%. New target from 27 December 2026 (spec §4): median energy error at most 15% and 80% within 25%, measured on a fresh set. Tuning set after the catalog-gap fixes: 98% labelled, median error 7.2%, 84% within 25% (pass). Fresh holdout set (50 new recipes, measured once on 27 December 2026): 92% labelled, median error 12.4% (met), 66% within 25% (not met). Of its 17 misses: 5 page problems (3 doubtful values, 2 HelloFresh pages with amounts for more servings or without amounts), 6 our errors (5 unlinked lines such as “Faschiertes” and “falsches Filet”, 1 wrong link, fixed), 6 unclear (serving suggestions, dressing, sizes). Fixes found with this set make it a tuning set: the next measurement needs a new holdout. After those fixes, holdout set 2 (50 new recipes, 7 new sites, 1 page value marked doubtful while collecting and dropped; measured once on 28 December 2026): 92% labelled, median error 14.7% (met), 69% within 25% (not met). Of its 15 misses, most are our errors: items the catalog lacks (seitan, rabbit, tarte flambée dough, prunes, condensed soup), a weight per piece in the note (“150–180 g each” counted once), frying oil counted in full, a can size read as a count (“14-ounce can”), and the upper end of a range. After fixes for those, holdout set 3 (50 new recipes, 4 new sites, 5 page values marked doubtful while collecting and dropped; measured once on 28 December 2026): 93% labelled, median error 14.4% (met), 73% within 25% (not met; 66% and 69% on the two earlier fresh sets). Label check (information only): on the 23 pages that state fat, saturates, sugars and salt, our label is the label of the page's own values for 14 (61%); of the 9 others, 3 get no label from us, 3 have page energy values half of ours or less (2 from one site, 1 HelloFresh), 3 sit at a level boundary. After fixes for holdout 3, holdout set 4 (50 new recipes, 9 new sites, 4 page values marked doubtful and dropped; measured once on 29 December 2026): 100% labelled, median error 11.4% (met), 74% within 25% (not met), same label as the page's own values for 20 of 22 pages (91%). Its 12 misses: 5 our errors (tilapia not in the catalog, a “6-bone pork loin rack” at one piece weight, a rotisserie chicken without a link, a ready-to-eat rice pouch counted as dry rice, US “tomato puree” linked to tomato paste), 1 page value too low for its own ingredients, 6 between 26% and 45% without a clear cause. On 29 December 2026 the owner changed the §4 target: median energy error at most 15% and our label the page's own label for 80% of the pages that state fat, saturates, sugars and salt (85% labelled stays). Holdout 4 had 91%, but the target was set after that result, so holdout set 5 decides. Holdout set 5 (50 new recipes, 5 page values marked doubtful and dropped; measured once on 29 December 2026): 96% labelled (met), median error 14.7% (met), same label as the page's own values for 18 of 25 pages (72%, not met), 67% within 25%. Target not met. Of the 7 other labels: 3 from our errors (stuffing mix, half-and-half and crab meat not in the catalog; can and bag sizes in brackets such as “1 (15-ounce can)” without a weight; “Kochsahne leicht” linked to whipping cream), 4 one level across a boundary with energy within 11%. Other our errors in this set: “Hähnchenunterkeulen” linked to a whole chicken (+270%), a weight per piece after “ca.” (“à ca. 200 g”) and in ounces (“6 ounces each”) counted once, a total in brackets (“(4 to 5 pounds)”) not used, asparagus by the stalk without a weight, wild boar not in the catalog. After fixes for the our-errors of holdouts 4 and 5 (29 December 2026; holdout 5 is now a tuning set; not fixed: a ready-to-eat rice pouch, which only its brand name gives away), holdout set 6 decides. Holdout set 6 (50 new recipes, 5 new sites, 3 page values marked doubtful and dropped; measured once on 29 December 2026): 96% labelled (met), median error 12.6% (met), same label as the page's own values for 27 of 32 pages (84%, met), 64% within 25%. **The §4 target is met.** Of its misses: 2 recipes without a label from our errors (“roasting joint” has no table values in any table; “Paprikaschoten” not linked), 5 other labels: 2 HelloFresh pages with spice mixes and pastes we cannot weigh, 2 vegan pages where our energy is 33% and 37% higher, 1 with energy within 1% and sugars and salt one level lower. Both errors fixed on 29 December 2026 (holdout 6 is now a tuning set: 100% labelled, 88% same label). Release decision (owner, 29 December 2026, after holdout set 5): release with the accuracy reached; tuning goes on after release (item 4.10). The §4 accuracy test is done; before release only the legal review (§14) remains. The owner answered the 13 expert-review questions on 21 December 2026 (spec §15) |
| 4.7 | Family nutrition reference | M | The user sets a typical family (adults, children, higher energy needs) and the reference intake and energy lines follow it. Today: one adult reference (nutrition spec §15). Needs the expert's advice on reference values for children |
| 4.8 | Pantry state "running low" | M | A third pantry state without quantities: the item goes on the shopping list and still counts as at home. Not before the beta (D12). It changes the fixed decision "in stock or out" in `CLAUDE.md` |
| 4.9 | Pantry scan: Clef-2 check of each find | M | Decided 27 December 2026: after the beta (D12). A second AI call gives each find of the scan a yes/no score; finds with 0.75 or more start ticked (measured on 25 photos: 95% right, 48% of visible items found; see 2.6). Each scan then uses 2 of the AI Gateway calls (30 per hour for all users) and about 50 AI units more. The tested code is kept with the private eval data |
| 4.10 | Nutrition accuracy tuning | M | Owner decision 29 December 2026: release with the accuracy reached, tuning goes on after release. Goal: the spec §4 targets (85% labelled, median energy error at most 15%, same label as the page for 80%). Each round: fixes on the tuning sets only (`scripts/eval/README.md`; catalog gaps with `gaps.eval.ts`), then one measurement on a new set of 50 recipes. First round: holdout set 6 met the target (96% labelled, median error 12.6%, same label 84%); its two errors are fixed, so it is a tuning set now. The next fresh set is holdout set 7 |

## Phase 5: Login and paid features

Spec rule: login comes only after the app is polished and feature complete. Each item needs approval for storage (Cloudflare D1, KV or Durable Objects) and login.

| # | Feature | Size | Depends on |
| --- | --- | --- | --- |
| 5.1 | Login | L | Phases 0 to 3 done; approval for storage |
| 5.2 | Household sharing | L | 5.1; shared library, rotation and pantry |
| 5.3 | Premium AI subscription (stronger model for picture import and pantry scan, no daily limit) | L | 5.1; payment; D3 (pricing after the beta); Impressum postal address (TODO in `src/config/legal.ts`) |
| 5.4 | Two-way Bring! sync | L | Official Bring! partner API access. No unofficial API (spec §8) |
| 5.5 | Reminders | L | 5.1 (D4): Web Push stores a push subscription per device |

## Decisions (made 19 December 2026)

1. **D1, pantry icons:** ~~one-color line SVG icons in Ink, one per aisle~~. Replaced on 19 December 2026: one symbol per item (`meal-rotation-pantry-symbols-spec.md`). All symbols are drawn (20 December 2026; 514 since rice, bean and lentil variants share one symbol each), so the aisle icons are gone; custom items show their first letter. The emoji go. Item 1.2.
2. **D2, success metrics:** count on the device, and testers send a beta report. No analytics service. Item 2.7.
3. **D3, business model:** the core app is free on the Workers AI free tier. Premium AI is a paid subscription with login. Pricing is set after the beta. Item 5.3.
4. **D4, reminders:** wait for login. Reminders move to phase 5 (item 5.5). The backend stays stateless until then.
5. **D5, new recipe recommendations:** out of v1. Decide with beta data (item 3.4).
6. **D6, input borders:** `--pencil`, no new token. Item 1.1.
7. **D7, spec conflicts:** update the spec to the code for conflicts 5, 6, 7, 8 and 9. For 9, also fix the network-failure message. Items 1.24 and 1.25.
8. **"Mark shop done":** add "Mark all as bought". Item 1.22.
9. **Hairline rows:** replace the lines with space or a quiet fill, after a design-doc update. Item 1.9.
10. **D10, weeks ahead and history (spec §14):** ship before the beta (item 2.11). Record past weeks from day one. No fixed horizon: the board goes as far ahead as the user wants, so frozen leftovers can be planned on their last good day. A forecast day has a solid Pencil outline and no shadow (a dashed outline stays "suggested"). Unconfirmed days count as not served for suggestions and history; the rotation moves on regardless, so a household that never ticks still gets the next recipe. The week review may ask about them. A shopping list covers 1 to 8 weeks, which the user picks; the default is this week and next week. Export and insights come later; day notes come with per-day servings (4.1).
11. **D11, leftovers (spec §15):** rice, thawed and freezer limits vary by profile (item 2.12). Leftovers get a tab of their own (item 2.13). No higher-risk profile in v1. Ate 1 covers lunch. The pantry scan does not log labelled containers.
12. **D12, design choices after the audit (24 December 2026, `audit-2026-12-24.md`):**
    - Week board: quiet day card, one menu in three groups, only tonight has a tick.
    - Leftovers: the tab stays, and a line on the week board shows what to eat next.
    - Rotation: a picture in onboarding, and a hint on the board for a weekday with one recipe.
    - Cooked: a past dinner counts as cooked unless the user changes it. Once a week the app asks if last week is right and if there are leftovers. This replaces "Unconfirmed days count as not served" in D10. A planned leftover is never assumed eaten.
    - Shopping: the button says "Shop" and the sheet names the days. The user sets the default of 1 to 4 weeks (2 at the start). This replaces the fixed default in D10.
    - Pantry: two states stay. "Running low" is a later feature (item 4.8).
    - Scope: no new features before the beta. Only audit fixes, device tests (2.1, 2.2) and beta metrics (2.7).

No decision is open. The open questions of spec §13 that the beta answers are in item 3.4.

## Dependencies

- Phase 0 before everything else: a red CI hides new failures.
- The design-doc update before 1.9.
- 2.7 before phase 3: beta data that is not collected cannot be used.
- 2.1 to 2.3 before 3.1: testers must not find the device bugs first.
- 2.11 before 3.1: the beta runs on the app with weeks ahead and history (D10).
- Phase 3 before phase 5: login comes after the app is polished (spec §9, `CLAUDE.md`).
