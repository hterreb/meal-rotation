# Style audit

> summary: Style audit of the Meal Chaser CSS against the written rules of Taste Skill 2.6 (github.com/Leonxlnx/taste-skill).
> Date: 2026-12-19. Scope: all `src/**/*.css` and the uncommitted pantry icons (`src/domain/itemIcon.ts`).
> Result: 5 findings, 1 unused rule. The design doc (`meal-rotation-design-document.html`) is the source of truth; each finding states if the design doc agrees.

## Method

- Rules: `skills/taste-skill/SKILL.md` and `references/gate.md` of Taste Skill 2.6 (MIT, commit of 2026-12-18).
- Check: manual. The CSS was searched for each rule.
- Not run: the browser gate (`gate.mjs`, `look.mjs`). The scripts are about 1.5 MB of unreviewed code and load files from CDNs. Most gate rules are for marketing pages (hero, 8 sections, motion quotas) and do not apply to this app.

## Findings

Biggest issue first.

### 1. Emoji pantry icons

- Where: `src/domain/itemIcon.ts` (uncommitted), shown by `.p-tile-icon` and `.p-row-icon` in `src/features/pantry/pantry.css`.
- Rule: "Use one-color icons." Gate check `icon-rainbow`: small icons in a section in three hues or more fail.
- Design doc: agrees with the rule. The swatch "Ink" is for "text, icons and the primary button". All icons in the design doc are line SVGs with `stroke="currentColor"`. The design doc has no emoji.
- Decision needed: use one-color line SVG icons in Ink, or keep the emoji and add them to the design doc as an exception.

### 2. Uppercase group headings

- Where: `src/features/pantry/pantry.css:28`, `.p-group h2` (`text-transform: uppercase; letter-spacing: .06em`, 12px).
- Rule: no uppercase labels or eyebrows.
- Design doc: agrees. It has no uppercase text.
- Also inconsistent: the list group headings (`src/features/list/list.css:35`, `.ls-group`) are 600 13px, sentence case.
- Fix: use the `.ls-group` style.

### 3. Two chip styles

- Where: `.tag-chip` in `src/components/recipe-card.css:4` (1px outline, raw `0.75rem`, raw `999px`) and `.r-tag` in `src/features/recipes/recipes.css:24` (wash fill, 12px, `--radius-round`).
- Rule: no badges; keep one look per element.
- Fix: remove `.tag-chip` and use `.r-tag` in `src/components/RecipeCard.tsx`.

### 4. Hairline rows

- Where: 1px row lines in `list.css` (`.ls-row`), `pantry.css:33`, `recipes.css` (`.r-ing li`, `.r-line`, `.r-pick`), `week.css` (`.menu-item`).
- Rule: gate check `hairline-heavy`. Rows ruled by 1px lines in more than two sections fail. Separate rows by space or a quiet fill.
- Design doc: the `--rule` token suggests the lines are intended. Low priority.
- Fix: none unless a quieter look is wanted.

### 5. Shadow not from a token

- Where: `src/features/week/week.css:44` (`.magnet`) and `src/features/recipes/recipes.css:46` (`.r-magnet`): `inset 0 0 0 1px rgba(23, 34, 77, .22), 0 1px 2px rgba(23, 34, 77, .28)`.
- Problem: the value is hard-coded twice and does not change in dark mode. The `--shadow-*` tokens do.
- Fix: add a `--shadow-magnet` token with a light and a dark value.

### Unused rule

- `src/features/week/week.css:48`, `.magnet--xs`: no element uses it. Its 10px text is below the 12px minimum (gate check `readable-size`). Not removed.

## Passes

- Type: body 17px, caption 13px, tab 12px. Taste Skill aims for 17px and 13px.
- No gradients, glow, purple, neon, italic or monospace.
- Reduced motion: every file with an animation or transition (`styles.css`, `week.css`, `pantry.css`) has a `prefers-reduced-motion` block.
- Shadows are neutral navy or black, no colored glow.
- Tap targets use `--tap-min`.

## Proposed fixes

1. Replace the emoji with one-color line SVG icons in Ink, or add emoji to the design doc as an exception.
2. Give `.p-group h2` the `.ls-group` style (600 13px, sentence case).
3. Remove `.tag-chip`; use `.r-tag` in `RecipeCard.tsx`.
4. Move the magnet shadow into a `--shadow-magnet` token with a dark value.
5. Keep the hairline rows unless a quieter look is wanted.
