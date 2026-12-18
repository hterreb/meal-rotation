# UI/UX and style audit

> summary: Static UI/UX and style audit of Meal Chaser, 2026-12-19, against two skill rule sets:
> ui-ux-pro-max (nextlevelbuilder/ui-ux-pro-max-skill, commit babcba7) and Taste Skill 2.6 (github.com/Leonxlnx/taste-skill).
> Scope: `src/` (TSX and CSS), `index.html`, the color tokens, and the pantry icons (`src/domain/itemIcon.ts`).
> Result: 10 findings (1 medium, 1 decision, 8 low), the checks that pass, and the checks that need a runtime test.
> The design doc (`meal-rotation-design-document.html`) is the source of truth. The audit did not change code.

## Method

- Source A, ui-ux-pro-max: `references/quick-reference.md` (§1–§10) and `references/pro-rules.md` (Pre-Delivery Checklist). The Python search scripts did not run; the two rule files hold the same rules.
- Source B, Taste Skill 2.6: `skills/taste-skill/SKILL.md` and `references/gate.md` (MIT, commit of 2026-12-18). The browser gate (`gate.mjs`, `look.mjs`) did not run: about 1.5 MB of unreviewed code that loads files from CDNs. Most gate rules are for marketing pages (hero, 8 sections, motion quotas) and do not apply to this app.
- Check: manual. The code was searched for each rule. Contrast: WCAG 2.x relative luminance, calculated for the light and dark tokens.
- Code state: `main` at 985662a (2026-12-19). It includes the emoji pantry icons (3541eb1).
- Each finding names its source: [A], [B] or [A+B].

## Findings

Biggest issue first.

### 1. Input borders have too little contrast (medium) [A]

- Rule: `color-accessible-pairs`, pro-rules "Icon Contrast" (control boundaries need 3:1, WCAG 1.4.11).
- Where: `.r-input` (`src/features/recipes/recipes.css:69`), `.ls-input` (`src/features/list/list.css:28`), `.p-search input` (`src/features/pantry/pantry.css:20`), `.field select` (`src/features/settings/settings.css:22`). All use `--rule` for the border.
- Measured:

  | Theme | `--rule` on `--enamel` | `--rule` on `--paper` |
  |-------|------------------------|-----------------------|
  | Light | 1.25:1 | 1.42:1 |
  | Dark  | 1.66:1 | 1.39:1 |

- The input fill (`--paper` on `--enamel`) also has low contrast, so the field edge is hard to see.
- Fix: use `--pencil` for input borders (5.25:1 light, 8.42:1 dark), or add an input-border token. This is a design-token change: check it against the design doc first.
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
- `touch-target-size` [A+B]: controls use the `--tap-min` token (44 px).
- `undo-support` [A]: week changes show a toast with an undo action.
- `alt-text` [A]: decorative pictures use `alt=""`. Scan previews have a text alternative.
- `toast-accessibility` [A]: toasts use `role="status"` / `aria-live="polite"`.

## Not checked (needs a runtime test)

- 375 px width and landscape orientation.
- Largest system text size.
- Dark mode as rendered on a device (the token contrast above is calculated, not measured on screen).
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
