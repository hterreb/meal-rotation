# AI import and scan tests (plan 2.4, 2.5, 2.6)

> summary: Two scripts that measure the real AI of a local Worker against fixed test sets.
> `run_urls.py`: URL import (40 recipe links). `run_images.py`: picture import (20 recipe pictures) and pantry scan (30 fridge and pantry photos).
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
   - `python3 -I scripts/eval/run_images.py ~/meal-chaser-eval pantry 60 -evidence`

`run_images.py` arguments: data folder, set (`pictures` or `pantry`), seconds between AI calls (default 60), and a tag for the results file (`results<tag>.json`; no tag overwrites `results.json`).

The AI Gateway rate limit answers `ai_busy` (503) when calls come too fast. Both scripts wait 60 seconds between calls and retry once after 2 minutes. A full run takes about 40 minutes.

## Scoring

- URL and picture import: a test passes when each expected ingredient line has an imported line with a similarity of 0.8 or more, and each imported line has an expected line with 0.8 or more (`difflib`, after lower case, Unicode NFKC and fraction clean-up). Picture import does not count section headings: the app keeps them as groups (`heading()` uses the same rule as `ingredientHeading()`).
- Pantry scan: a find with a confidence of 0.75 or more counts as a pick (the app pre-selected these until 20 December 2026). Precision = picks that are in `sure` (or in `sure` or `maybe`) divided by all picks. Recall = picks in `sure` divided by all `sure` items. The results keep all finds with their confidence, so you can test other thresholds without a new run.
