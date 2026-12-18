# UI/UX and style audit

> summary: Static UI/UX and style audit of Meal Chaser, 2026-12-19, against two skill rule sets:
> ui-ux-pro-max (nextlevelbuilder/ui-ux-pro-max-skill, commit babcba7) and Taste Skill 2.6 (github.com/Leonxlnx/taste-skill).
> Part 2 adds an Apple HIG design review (dickwu/apple-design-skill) and a customer journey map (joeyvansommeren/journey-mapper).
> Scope: `src/` (TSX and CSS), `index.html`, the color tokens, the pantry icons (`src/domain/itemIcon.ts`), and the user flows end to end.
> Result: part 1 has 9 findings (1 medium, 1 decision, 7 low). Part 2 has 14 findings (1 critical, 2 high, 6 medium, 5 low) and 9 conflicts with the spec or design doc.
> The biggest issue is finding 10: text does not scale with the text-size setting.
> The design doc (`meal-rotation-design-document.html`) is the source of truth. The audit did not change code.

## Method

- Source A, ui-ux-pro-max: `references/quick-reference.md` (§1–§10) and `references/pro-rules.md` (Pre-Delivery Checklist). The Python search scripts did not run; the two rule files hold the same rules.
- Source B, Taste Skill 2.6: `skills/taste-skill/SKILL.md` and `references/gate.md` (MIT, commit of 2026-12-18). The browser gate (`gate.mjs`, `look.mjs`) did not run: about 1.5 MB of unreviewed code that loads files from CDNs. Most gate rules are for marketing pages (hero, 8 sections, motion quotas) and do not apply to this app.
- Check: manual. The code was searched for each rule. Contrast: WCAG 2.x relative luminance, calculated for the light and dark tokens.
- Code state: `main` at 985662a (2026-12-19). It includes the emoji pantry icons (3541eb1).
- Source C, apple-design skill (dickwu/apple-design-skill, MIT; the Apple guideline text in it is Apple's and is not covered by MIT), Review mode with its five lenses. Each HIG citation is quoted from the skill's `references/hig/*.md` page. Contrast: the skill's `scripts/contrast.mjs` on the real tokens. Visual pass: Vite dev server and Playwright at 390×844, light and dark, one German run, 16 screenshots (not in the repo).
- Source D, journey-mapper (joeyvansommeren/journey-mapper, Apache-2.0): an NN/g customer journey map and service blueprint with 12 journeys, 59 moments and 5 actors. It is kept outside the repo, as a private claude.ai artifact. The map marks its pain points as assumptions; the [D] findings below are checked against the code.
- Part 2 code state: `main` at 8811142 (2026-12-19).
- Each finding names its source: [A], [B], [C], [D] or a combination.

## Findings

Biggest issue first.

### 1. Input borders have too little contrast (medium) [A+C]

- Rule: `color-accessible-pairs`, pro-rules "Icon Contrast" (control boundaries need 3:1, WCAG 1.4.11). [C]: `color.md › Inclusive color` ("insufficient contrast can cause icons and text to blend with the background").
- Where: `.r-input` (`src/features/recipes/recipes.css:69`), `.ls-input` (`src/features/list/list.css:28`), `.p-search input` (`src/features/pantry/pantry.css:20`), `.field select` (`src/features/settings/settings.css:22`). All use `--rule` for the border.
- Measured:

  | Theme | `--rule` on `--enamel` | `--rule` on `--paper` |
  |-------|------------------------|-----------------------|
  | Light | 1.25:1 | 1.42:1 |
  | Dark  | 1.66:1 | 1.39:1 |

- The input fill (`--paper` on `--enamel`) also has low contrast, so the field edge is hard to see.
- [C] also found: the pantry tiles (`.p-tile`, `src/features/pantry/pantry.css:87`), and the dashed free-day and drop-target outlines on the Week board. In dark mode the empty days nearly vanish; their text still reads. The axe-core run in `e2e/11-accessibility.spec.ts` does not test WCAG 1.4.11, so it passes.
- Fix: use `--pencil` for input borders (5.25:1 light, 8.42:1 dark), or add an input-border token. [C] proposes `--field-edge` (light about `#7A8590`, dark about `#6C7AA8`), used only for input, select and search borders. This is a design-token change: check it against the design doc first.
- Dividers that use `--rule` are decorative. They do not need 3:1 (see finding 9).

### 2. Emoji pantry icons (decision) [A+B]

- Where: `src/domain/itemIcon.ts` (commit 3541eb1), shown by `.p-tile-icon` and `.p-row-icon` in `src/features/pantry/pantry.css` and in `src/features/list/ShopThisWeek.tsx`.
- Rules: [A] `no-emoji-icons`, pro-rules "No Emoji as Structural Icons". [B] "Use one-color icons"; gate check `icon-rainbow` (small icons in a section in three hues or more fail).
- Design doc: agrees with the rules. The swatch "Ink" is for "text, icons and the primary button". All icons in the design doc are line SVGs with `stroke="currentColor"`. The design doc has no emoji. The spec does not mention emoji.
- Current state: the emoji are decorative, next to the item name, with `aria-hidden="true"`. Screen readers are not affected.
- Risk: 🫑 🫘 🫙 🫓 🫐 need Unicode 13–14 emoji fonts. Older Android versions show an empty box. The glyphs look different on each platform and do not follow the theme.
- Decision needed: use one-color line SVG icons in Ink (in the style of `src/components/icons.tsx`), or keep the emoji, add them to the design doc as an exception, and replace the Unicode 13–14 glyphs with older ones.

### 3. The recipe hero picture causes a layout shift (low) [A]

- Rule: `image-dimension`, `content-jumping` (CLS).
- Where: `.r-hero` (`src/features/recipes/recipes.css:37`) has `width: 100%; max-height: 240px` but no height and no aspect ratio. The content below moves when the picture decodes.
- Fix: add `aspect-ratio: 16/9` (or a fixed `height: 240px`) with the existing `object-fit: cover`.

### 4. Uppercase group headings (low) [B]

- Where: `src/features/pantry/pantry.css:28`, `.p-group h2` (`text-transform: uppercase; letter-spacing: .06em`, 12px).
- Rule: no uppercase labels or eyebrows.
- Design doc: agrees. It has no uppercase text.
- Also inconsistent: the list group headings (`src/features/list/list.css:35`, `.ls-group`) are 600 13px, sentence case.
- Fix: use the `.ls-group` style.

### 5. Two chip styles (low) [B]

- Where: `.tag-chip` in `src/components/recipe-card.css:4` (1px outline, raw `0.75rem`, raw `999px`) and `.r-tag` in `src/features/recipes/recipes.css:24` (wash fill, 12px, `--radius-round`).
- Rule: no badges; keep one look per element.
- Fix: remove `.tag-chip` and use `.r-tag` in `src/components/RecipeCard.tsx`.

### 6. Fixed color values that do not change in dark mode (low) [A+B]

- Rules: [A] pro-rules "Scrim and modal legibility", `color-semantic`. [B] shadows come from tokens.
- Where:
  - Magnet shadow, hard-coded twice: `src/features/week/week.css:44` (`.magnet`) and `src/features/recipes/recipes.css:46` (`.r-magnet`): `inset 0 0 0 1px rgba(23, 34, 77, .22), 0 1px 2px rgba(23, 34, 77, .28)`. The `--shadow-*` tokens have dark values; this shadow does not.
  - Scrims: `.menu-scrim` (`src/features/week/week.css:169`, `rgba(23, 34, 77, .35)`) and `.r-scrim` (`src/features/recipes/recipes.css:113`, `rgba(23, 34, 77, .5)`). In dark mode a navy scrim on the navy `--enamel` (#0F1532) makes the background almost no darker.
- Fix: add a `--shadow-magnet` token and a `--scrim` token, each with a light and a dark value (for the dark scrim, for example black at 55–60%).

### 7. 10 px text on the extra-small magnets (low) [A+B]

- Rules: [A] `readable-font-size`, `font-scale`. [B] gate check `readable-size`. Both set a 12 px minimum.
- Where: `.magnet--xs` (`src/features/week/week.css:48`), used in the tray (`src/features/week/Tray.tsx:36`, `size="xs"`).
- Correction: the Taste Skill pass reported this rule as unused. It is in use: `Magnet` builds the class name from its `size` prop (`magnet--${size}`), so a search for the literal class name does not find it.
- Screen readers get the day names from the `role="img"` label on `.tray-days`. The problem is visual only.
- Fix: 11–12 px text, or a single letter at the `xs` size.

### 8. The stacking order has no scale (low) [A]

- Rule: `z-index-management`.
- Where: 9 files use z-index values 1, 2, 10, 20, 30, 40, 50, 60 without a shared scale.
- Effects: the settings sheet (`z-index: 50`) covers the update toast (`40`). Onboarding and the update toast both use `40`.
- Fix: z-index tokens in `src/styles.css` (base, tray, sheet, scrim, toast). Do this only if an overlap bug occurs.

### 9. Hairline rows (low) [B]

- Where: 1px row lines in `list.css` (`.ls-row`), `pantry.css:33`, `recipes.css` (`.r-ing li`, `.r-line`, `.r-pick`), `week.css` (`.menu-item`).
- Rule: gate check `hairline-heavy`. Rows ruled by 1px lines in more than two sections fail. Separate rows by space or a quiet fill.
- Design doc: the `--rule` token suggests the lines are intended.
- Fix: none unless a quieter look is wanted.

## Findings, part 2: Apple HIG review and journey map

Biggest issue first. Numbers continue from part 1.

### 10. Text does not scale with the text-size setting (critical) [C]

- Rules: `accessibility.md › Vision` ("give people the option to enlarge text by at least 200 percent"), `typography.md › Supporting Dynamic Type` ("Keep text truncation to a minimum as font size increases"), `layout.md › Adaptability`. `cross-platform.md` maps text scaling on the web to `rem` units.
- Where: the type tokens are fixed px (`src/styles.css:36-43`, for example `--type-body: 400 17px/24px`). The CSS has 51 font declarations in px and 1 in rem. With `html { font-size: 200% }` on a live page, the body text stays at 17 px.
- Layout: the day-card title is one line with an ellipsis (`.card-title`, `src/features/week/week.css:71`). Long titles are cut at 100% already. `.mini` has a fixed `height: 44px` (`week.css:102`); the dock button and list buttons have fixed 52 px heights (`week.css:29`, `list.css:5`).
- Design doc: agrees with the rule ("Layouts hold up to 200% text. Day cards wrap to two lines"). The code is behind the doc.
- Browser page zoom still works. The gap is for the OS and browser text-size setting.
- Fix: change the type tokens to rem with unitless line heights. Change fixed heights to `min-height`. Let `.card-title` wrap to two lines (`-webkit-line-clamp: 2`). Add a test with `html { font-size: 200% }` to `e2e/11-accessibility.spec.ts`.

### 11. Four ways to close a full-screen sheet (high) [C]

- Rules: `sheets.md › Anatomy` (the Back button "isn't intended to dismiss a sheet"), `sheets.md › Mobile (iOS, iPadOS)` (Cancel on the leading edge, Done on the trailing edge).
- Where:
  - Settings and Privacy: a filled "Close" pill on the trailing edge (`src/features/settings/SettingsSheet.tsx:55`, `src/features/legal/LegalSheet.tsx:43`, `settings.css:13`).
  - Recipe sheets: a leading chevron labelled "Back" (`src/features/recipes/ui.tsx:42-44`, string `recipes.close`).
  - Pantry scan: a trailing X in a grey circle (`src/features/pantry/PantryScanSheet.tsx:136`, `pantry.css:59`).
  - Shop this week: a trailing bare X (`src/features/list/ShopThisWeek.tsx:126`, `list.css:55`).
- Fix: one shared sheet header. A leading X labelled "Close" (44 px), the title, and a trailing "Done" only where a save happens. Use it in all five sheet headers (`.sheet-head`, `.r-sheet-bar`, `.ls-sheet-head`, `.p-sheet-top`, `.menu-sheet`).

### 12. Privacy and Imprint show as primary buttons (high) [C]

- Rule: `buttons.md › Style` (a prominent style only for the most likely action in a view).
- Where: `src/features/settings/SettingsSheet.tsx:103-104` uses `className="btn legal-link"`. `.btn` (`settings.css:13`) overrides the quiet row style of `.legal-link` (`legal.css:7`). The computed background is `rgb(23, 34, 77)`: two full-width dark pills with the same weight as Close.
- Fix: `.btn.legal-link` for higher specificity, or list rows with a trailing chevron.

### 13. Android Back closes the app, not the sheet (medium) [C]

- Rule: `sheets.md › Mobile (iOS, iPadOS)` ("Support swiping to dismiss a sheet").
- Where: sheets are React state only. `src/components/sheetStack.ts` adds no history entry and has no `popstate` handler. In the installed PWA, the Android Back gesture closes the app while a sheet is open.
- Fix: `history.pushState` when a sheet opens; close the topmost sheet on `popstate`. Swipe-down to close is optional.

### 14. The Suggestions switch looks like a checkbox (medium) [C]

- Rules: `toggles.md › Mobile (iOS, iPadOS)` ("Use the switch toggle style only in a list row"), `toggles.md › Best practices` ("Make sure the visual differences in a toggle's state are obvious").
- Where: `src/features/settings/SettingsSheet.tsx:80` has `type="checkbox" role="switch"`, styled only with `accent-color` (`settings.css:23`). Screen readers get a switch; users see a square checkbox.
- Fix: `appearance: none`, a track of about 51×31 px with a thumb, ink fill when on, track edge at 3:1 or more. Keep the 44 px row.

### 15. Two controls are smaller than 44 px (medium) [C]

- Rule: `accessibility.md › Mobility` (44×44 pt default control size). This is an exception to the `touch-target-size` pass below.
- Where: `.update-toast button` has `min-height: 36px` (`src/styles.css:173`). `.r-thumb-x` is 36×36 px (`src/features/recipes/recipes.css:101`).
- Fix: 44 px for both. For `.r-thumb-x`, keep the visible circle and extend the hit area with `::after { inset: -8px }`, as the day chips do (`recipes.css:49`).

### 16. The settings icon looks like a sun (medium) [C]

- Rule: `buttons.md › Content` ("associate familiar actions with familiar icons").
- Where: `src/features/settings/SettingsSheet.tsx:22-25`, a circle with eight rays. It reads as a brightness or theme control. `dark-mode.md › Best practices` advises against an in-app theme switch, so the wrong expectation is likely.
- Fix: a gear or sliders icon in the same stroke style (1.75, 24 px).

### 17. The Bring! hand-off cannot confirm success (medium) [D]

- Where:
  - `sendWeekToBring` records the export (`markExported`, `src/features/list/send.ts:15`) before the app opens Bring! (`location.href = deeplink`, `src/features/list/ListScreen.tsx:85`, `src/features/list/ShopThisWeek.tsx:67`). The app cannot tell whether Bring! opened.
  - A network failure of `/api/bring` shows `list.fallback`, "Bring! didn't open. Is it installed?" (`ListScreen.tsx:87-89`, `src/features/list/i18n.ts:14`). At that point Bring! was never involved.
  - The signed link expires after 60 minutes (`src/api/contract.ts:81`). The expired page (`worker/bring.ts`) has no link back to the app.
- Fix: a separate message for a network failure ("No connection. Your list stays here."). A link back to meal.chaser.page on the expired page.

### 18. AI error messages mislead, and quota exhaustion is invisible (medium) [D]

- Where:
  - `mapAiError` (`worker/ai.ts:19`) maps "rate limit", "too many requests" and "capacity" to `ai_quota_exhausted`. A short capacity problem then tells the user to try again tomorrow (`recipes.error.quota`, `src/features/recipes/i18n.ts:86`).
  - A Turnstile failure always says "Reload the page" (`recipes.error.turnstile`, `i18n.ts:89`).
  - The per-IP rate limit runs before the cache lookup, so cached results also use a slot of the 10 per 60 s allowance (`worker/index.ts`, `wrangler.jsonc`).
  - Handled errors (`HttpError`, `worker/index.ts:310`) do not go to Sentry, so the operator does not see when the daily AI allocation runs out.
- Fix: a separate code for a temporary capacity error ("Try again in a minute"). Report `ai_quota_exhausted` to Sentry as a message, without user data.

### 19. No high-contrast variant (low) [C]

- Rule: `accessibility.md › Vision` (a higher-contrast scheme when Increase Contrast is on).
- Where: no CSS file has a `prefers-contrast` block. All text pairs pass today (5.25:1 or more), so this is polish.
- Fix: `@media (prefers-contrast: more)` with darker `--pencil` and `--rule` values.

### 20. Legal lists use an undefined spacing token (low) [C]

- Where: `src/features/legal/legal.css:4` uses `var(--space-5)`. The scale in `src/styles.css:45` has no `--space-5`, so the list indent is 0 and the bullets hang in the page margin.
- Fix: `var(--space-6)`, or add `--space-5: 20px`.

### 21. Empty "Install app" section, storage notice with no action (low) [C]

- Rule: `settings.md › Best practices` ("Minimize the number of settings you offer").
- Where: on desktop browsers and in the installed PWA, the "Install app" section shows only its heading (`src/features/settings/SettingsSheet.tsx:86-95`). The notice "Not kept: the browser may clear your data if space runs low" gives no next step.
- Fix: show the section only when it has content. Add one next step to the notice, for example "Add to Home Screen to keep your data".

### 22. "Shop done" needs a second round of ticks after Bring! (low) [D]

- Where: "Mark shop done" is disabled until a line is ticked in the app (`src/features/list/ListScreen.tsx:194`). A user who ticked the items in Bring! must tick them again in the app to restock the pantry.
- Spec: two-way sync with Bring! is a "Later" item, so this is expected for now.
- Fix: a "Mark all as bought" action in the shop-done flow, or accept the gap until two-way sync.

### 23. The first onboarding step is a title and one sentence (low) [C]

- Rule: `onboarding.md › Best practices` ("Teach through interactivity").
- Where: step 1 of `src/features/onboarding/Onboarding.tsx` shows a title, one sentence, "Step 1 of 3", Skip and Next on an otherwise empty screen.
- Fix: show one live magnet or day card on the first step.

## Conflicts with the spec or the design doc

Flagged, not resolved. Each needs a decision.

1. Text scaling (finding 10): the design doc requires 200% text and two-line day cards. The code truncates. The code is behind the doc.
2. `--rule` (finding 1): the token is defined in the design doc's `:root`. A new `--field-edge` token leaves it alone; a change to `--rule` needs a design-doc update.
3. Tab icons: the HIG prefers filled tab icons (`tab-bars.md › Best practices`). The outline icons come from the design doc's tab bar (`src/components/TabBar.tsx:6`). No change proposed.
4. Full-screen sheets (CLAUDE.md): the HIG grabber and medium detent are for resizable sheets, so they are not proposed. Swipe-to-close and a leading Close (findings 11, 13) fit the decision.
5. §7 ingredient linking: the spec says AI links ingredients at import. The code matches locally first and calls `/api/link` at save, only for unmatched lines, with a timeout. Failures are ignored (`src/features/recipes/save.ts:54-68`).
6. §7 and §10 suggestion outcomes: the spec lists accepted, dismissed and replaced. `src/db/types.ts:90` also has `skipped` and `swapped`.
7. §6 onboarding: the spec seeds about 30 staples. Skip (`src/features/onboarding/Onboarding.tsx:48`) leaves the pantry empty. The Pantry tab offers the staples later.
8. §5 entry points: the spec lists "share a page to the app". The manifest `share_target` (`vite.config.ts:37`) works on Android only. iOS users use the paste button.
9. §8 Bring! fallback: the spec falls back in the app if Bring! is not installed. The code cannot detect a missing Bring! app, only a failed `/api/bring` call (finding 17).

## Checks that pass

- `viewport-meta` [A]: `width=device-width, initial-scale=1, viewport-fit=cover`. Zoom is not disabled.
- `lang` [A]: `src/i18n/index.ts` sets `document.documentElement.lang` when the language changes.
- Reduced motion [A+B]: every file with an animation or transition (`styles.css`, `week.css`, `pantry.css`) has a `prefers-reduced-motion` block. The `useReducedMotion` hook covers drag motion.
- `focus-states` [A]: 11 `:focus` / `:focus-visible` rules. The only `outline: none` is on `.r-sheet-title`, which is a programmatic focus target (`tabIndex={-1}`).
- `dialog-focus`, `escape-routes`, `focus-not-obscured` [A]: all modal sheets use `src/components/sheetStack.ts`. Focus moves in, Tab stays inside, the rest of the app is inert, Escape closes the topmost sheet, and focus returns to the opener.
- `aria-labels` [A]: all 95 buttons have a visible text or an `aria-label`. No icon-only button is unlabeled.
- `icon-style-consistent` [A]: one SVG family (outline, 1.75 stroke, round ends), `aria-hidden="true"`.
- `color-contrast` (text) [A]: every text token meets 4.5:1 in both themes.

  | Pair | Light | Dark |
  |------|-------|------|
  | `--ink` on `--enamel` / `--paper` | 13.44 / 15.30 | 15.81 / 13.26 |
  | `--pencil` on `--enamel` / `--paper` | 5.25 / 5.98 | 8.42 / 7.06 |
  | `--alert` on `--enamel` / `--paper` | 5.77 / 6.57 | 7.81 / 6.55 |

- Magnet lettering [A] (`--lettering` on the 7 weekday colors): 5.43:1 (tomato) to 10.60:1 (corn).
- Type [B]: body 17px, caption 13px, tab 12px. Taste Skill aims for 17px and 13px.
- Style [B]: no gradients, glow, purple, neon, italic or monospace. Shadows are neutral navy or black, no colored glow.
- `safe-area-awareness` [A]: all fixed headers, footers, the tab bar and the toasts use `env(safe-area-inset-*)`.
- `viewport-units` [A]: no `100vh`.
- `touch-target-size` [A+B]: controls use the `--tap-min` token (44 px). Two exceptions: finding 15.
- `undo-support` [A]: week changes show a toast with an undo action.
- `alt-text` [A]: decorative pictures use `alt=""`. Scan previews have a text alternative.
- `toast-accessibility` [A]: toasts use `role="status"` / `aria-live="polite"`.

## Not checked (needs a runtime test)

- 375 px width and landscape orientation.
- Largest system text size on a real device. Finding 10 used an emulation (`html { font-size: 200% }`).
- Dark mode as rendered on a device (the token contrast above is calculated, not measured on screen). Part 2 has dark screenshots from desktop Chromium only.
- VoiceOver and TalkBack, drag gestures, and haptics.
- Press feedback timing and the 8 px gap between touch targets.
- Recipe list performance with many pictures. The `<img>` elements have no `loading="lazy"`. The pictures are local blob URLs, so the effect is on decode and memory, not on the network.
- The Taste Skill browser gate (`gate.mjs`, `look.mjs`).

The Playwright suite in `e2e/` can cover the first three items.

## Proposed fixes

1. Give inputs a 3:1 border (`--pencil` or a new token), after a check against the design doc.
2. Replace the emoji with one-color line SVG icons in Ink, or add emoji to the design doc as an exception.
3. Add `aspect-ratio: 16/9` to `.r-hero`.
4. Give `.p-group h2` the `.ls-group` style (600 13px, sentence case).
5. Remove `.tag-chip`; use `.r-tag` in `RecipeCard.tsx`.
6. Add `--shadow-magnet` and `--scrim` tokens with dark values.
7. Use 11–12 px text (or one letter) on `.magnet--xs`.
8. Add z-index tokens only if an overlap bug occurs.
9. Keep the hairline rows unless a quieter look is wanted.
10. Change the type tokens to rem, fixed heights to `min-height`, and let day-card titles wrap to two lines. Add a 200% text test.
11. One shared sheet header with a leading Close, in all five sheets.
12. Fix the cascade: `.btn.legal-link`, or list rows.
13. A history entry per open sheet, so that Android Back closes the sheet.
14. Style the Suggestions switch as a switch.
15. 44 px for `.update-toast button` and `.r-thumb-x`.
16. Replace the sun-like settings icon with a gear or sliders icon.
17. A separate network-failure message for Bring!, and a link back to the app on the expired page.
18. A separate code for temporary AI capacity errors; report `ai_quota_exhausted` to Sentry.
19. Add a `prefers-contrast: more` block.
20. Define `--space-5` or use `--space-6` in `legal.css:4`.
21. Hide the empty "Install app" section; give the storage notice a next step.
22. A "Mark all as bought" action, or accept the gap until two-way sync with Bring!.
23. Show one live magnet or day card on the first onboarding step.
24. Decide the 9 conflicts with the spec or the design doc.
