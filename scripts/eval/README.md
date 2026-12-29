# AI import and scan tests (plan 2.4, 2.5, 2.6)

> summary: Scripts that measure the real AI of a local Worker, and the nutrition calculation, against fixed test sets.
> `run_urls.py`: URL import (40 recipe links). `run_images.py`: picture import (20 recipe pictures) and pantry scan (30 fridge and pantry photos).
> `nutrition.eval.ts` with `link_nutrition.py`: nutrition accuracy (50 recipe pages that state calories per serving; nutrition spec §4).
> `gaps.eval.ts`: the ingredient lines the device cannot link, on a corpus of 276 recipe pages (catalog gaps).
> The test sets (answer keys, photos, saved pages, results) are NOT in this repo: they have their own licences. They are in a private folder, by default `~/meal-chaser-eval`.
> Results of the first runs: `project-plan.md`, items 2.4, 2.5 and 2.6.

## Test sets

The data folder holds one subfolder for each set. Each subfolder has an answer key, the source files and the results of each run.

| Set | Answer key | Files | Key fields |
|---|---|---|---|
| URL import | `urls/urls.json` | `urls/html/` (pages saved at collection time) | `url`, `lang`, `hasSchemaRecipe`, `title`, `servings`, `ingredients` |
| Picture import | `pictures/pictures.json` | `pictures/files/` | `file`, `kind` (printed, handwritten, screenshot), `lang`, `title`, `ingredients`, `source`, `license`, `author` |
| Pantry scan | `pantry/pantry.json` | `pantry/files/` | `file`, `kind` (fridge, pantry, counter), `sure`, `maybe`, `notInCatalog` (catalog item ids), `source`, `license`, `author` |

The URL test sends the live URL, so a changed page can change the result. `urls/html/` keeps the page as it was when the answer key was written.

Keep the data folder private. Do not commit photos, pages or answer keys to this repo.

## Run

1. Put Cloudflare's Turnstile test secret in `.dev.vars` (the test secret always passes; localhost skips the hostname and action checks).
2. Start the dev server on port 5199: `npx vite --port 5199 --strictPort` (Node 24). The AI calls use the real Workers AI binding (remote bindings).
3. Run one test:
   - `python3 -I scripts/eval/run_urls.py ~/meal-chaser-eval`
   - `python3 -I scripts/eval/run_images.py ~/meal-chaser-eval pictures`
   - `python3 -I scripts/eval/run_images.py ~/meal-chaser-eval pantry 150 -evidence`

`run_images.py` arguments: data folder, set (`pictures` or `pantry`), seconds between AI calls (default 150), and a tag for the results file (`results<tag>.json`; no tag overwrites `results.json`).

The AI Gateway allows 30 AI calls per hour for all users together, live users included. Above that it answers `ai_busy` (503; the Worker log shows `2003: Rate limited`). Both scripts wait 150 seconds between calls (24 per hour, 6 stay free for live users) and retry once after 2 minutes. A run of 30 photos takes about 75 minutes. Run tests at night, when few people use the app.

## Nutrition accuracy (nutrition spec §4)

Set: `nutrition/set.json` (`url`, `lang`, `site`, `file` relative to the data folder). Each page has schema.org Recipe JSON-LD with ingredients, servings and `nutrition.calories` per serving.

1. `npx vitest run --config scripts/eval/vitest.nutrition.mjs` (Node 24). It runs the app's path (page, `extractStructuredRecipe`, draft lines, local link, `calculateNutrition` without the page's own values) and writes `nutrition/unmatched.json` and `nutrition/results<TAG>.json`.
2. Lines the device cannot link go to the AI, as at save: one call per recipe with the lines of that recipe. Start the dev server, then `PORT=<port> python3 -I scripts/eval/link_nutrition.py ~/meal-chaser-eval [seconds between calls]`. Use 60 to 90 seconds: the AI Gateway rate limit answers `ai_busy`. A recipe that fails 3 times is skipped; run the script again later. It caches the answers in `nutrition/links.json`, so a second run sends only the missing lines.
3. Run step 1 again. It prints one line per recipe and two summaries: `local` (device links only) and `ai` (with the cached AI links, as in the app).

Targets (nutrition spec §4, 29 December 2026): 85% of the recipes get a label; median energy error per serving at most 15%; our label is the page's own label for 80% of the pages that state fat, saturates, sugars and salt (a recipe without a label counts as different). The page's label is rated with our serving weight and vegetables. Within 25% and 15% of energy are printed for comparison. The summary line says PASS or FAIL. `SHOW=<part of a title>` (or `*` for all) prints the grams and kcal of each line of that recipe. `TAG=<tag>` keeps earlier results.

Two sets: `nutrition/set.json` (50 recipes, used to tune the calculation) and `nutrition/holdout/set.json` (50 other recipes, collected 27 December 2026, never used for tuning). Run the holdout with `SET=nutrition/holdout/set.json`. Only the holdout result counts for the targets; after a run on it, do not tune on what it shows. Collect a new holdout set for the next check: `nutrition/holdout2/set.json` (collected 27 December 2026). When you collect, mark an entry `"doubtful": "<reason>"` if its stated energy looks impossible for its own ingredients and yield; the runner drops it and says how many. Mark only while collecting, never after a run. Holdouts 2 to 5 became tuning sets on 28 and 29 December 2026. Holdout 6 met the §4 target on 29 December 2026 (measured once); a fix found with it makes it a tuning set, and the next fresh set is `nutrition/holdout7/set.json`.

The reference is the page's own value, which the publisher also estimated. A difference is not always our error.

## Catalog gaps (corpus)

Set: `nutrition/corpus/set.json`, 276 recipe pages from 23 sites of the test sets, collected 29 December 2026 with `scripts/corpus.py` in the data folder. No calories needed. It is tuning data: a new holdout set skips its URLs.

`npx vitest run --config scripts/eval/vitest.gaps.mjs` (Node 24, `TOP=<n>` lines). It runs the app's path up to the local link and prints the lines the device cannot link, by their summed share of the recipe's weighed grams. `none`: no catalog phrase in the text, a gap the AI cannot fill from its candidates either. `part`: a catalog phrase inside; the AI decides at save. 29 December 2026: 29.9% of the weighed grams unlinked on the device, 23.8% after the describing words and synonyms of that day.

## Scoring

- URL and picture import: a test passes when each expected ingredient line has an imported line with a similarity of 0.8 or more, and each imported line has an expected line with 0.8 or more (`difflib`, after lower case, Unicode NFKC and fraction clean-up). Picture import does not count section headings: the app keeps them as groups (`heading()` uses the same rule as `ingredientHeading()`).
- Pantry scan: a find with a confidence of 0.75 or more counts as a pick (the app pre-selected these until 20 December 2026). Precision = picks that are in `sure` (or in `sure` or `maybe`) divided by all picks. Recall = picks in `sure` divided by all `sure` items. The results keep all finds with their confidence, so you can test other thresholds without a new run.
