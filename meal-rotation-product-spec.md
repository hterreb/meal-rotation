# Meal Chaser — product spec

Draft v0.7 · 19 December 2026

Meal Chaser is a lightweight app that pins your favourite recipes to weekdays, suggests what fits each day, checks the plan against your pantry and sends whatever is missing to a Bring! shopping list.

## 1. Problem and goals

**Problem.** Deciding what to cook is a daily chore, yet the answer usually comes from the same short list of favourites. Full meal planners ask for a fresh plan every week. Recipes sit scattered across bookmarks, screenshots and cookbooks, and the shopping list is rebuilt by hand each time.

**Who it is for.** Households of one to four people who cook at home most weeknights from a known set of favourites and already use Bring! for shopping.

| Goal | Target |
| --- | --- |
| Plan a week fast | Under 60 seconds once the library holds 7 or more recipes |
| Get a recipe in fast | Under 30 seconds from link or picture to saved |
| Buy only what is missing | One tap from plan to a merged list in Bring! |
| Stay light | Four screens, no account needed to start |

**Not in scope for v1:** tracking what people eat, recipe discovery or social feeds, grocery delivery and prices, barcode scanning and expiry dates, step-by-step cook mode.

**Later release:** nutrition labels and a balanced week. The feature spec is `meal-rotation-nutrition-feature.md`. Tracking what people eat stays out.

## 2. How it works

1. **Collect.** Save a favourite by pasting a link, taking a picture or typing it in.
2. **Assign.** Drag a recipe card onto the weekdays it belongs to: tacos on Tuesday, pizza on Friday. The app suggests the day that fits best.
3. **Rotate.** Each week the app proposes one recipe per day, cycling through that day’s favourites.
4. **Adjust.** Drag cards between days to swap them, or shuffle and skip a day. Free days come with a suggestion.
5. **Check the pantry.** Confirm which of the week’s ingredients are already at home, by tapping or by scanning a shelf.
6. **Shop.** The missing items become one merged list, sent to Bring! in a tap.

## 3. Scope

| Feature | What it does | Phase |
| --- | --- | --- |
| Recipe library | Stores favourites: title, picture, servings, ingredients, steps, source link | MVP |
| Import from URL | Turns a recipe link into a saved recipe | MVP |
| Import from picture | Turns a photo or screenshot into a saved recipe | MVP |
| Manual entry and edit | Type or correct a recipe by hand | MVP |
| Weekday rotation | Assigns recipes to weekdays and cycles through them week by week | MVP |
| This week | Seven day cards with swap, shuffle and skip | MVP |
| Drag-and-drop recipe cards | Cards are dragged from a favourites tray onto days, between days and into a new order | MVP |
| Pantry | Tracks what is at home as in stock or out | MVP |
| Pantry photo scan | Turns photos of shelves, cupboards or the fridge into pantry items | MVP |
| Smart tags | AI labels each recipe at import with dish type, main ingredient, cuisine, effort and appliance | MVP |
| Starter recipes | Onboarding offers seven ready dinners, one for each weekday, so the first week is planned at once | MVP |
| Recipe ideas | Links to one recommended recipe site per language, with a collection page for each appliance | MVP |
| Day and recipe suggestions | Suggests the best-fitting weekday for a recipe and the best-fitting recipes for a free day, each with a reason | MVP |
| Fill my week | Fills every free day in one tap | MVP |
| Pantry match | Shows how much of each recipe is already at home | MVP |
| Shopping list | The week’s ingredients minus the pantry, merged and grouped by aisle | MVP |
| Send to Bring! | Exports the list through Bring!’s recipe-import link | MVP |
| Per-day servings | Scales one day’s recipe up or down | Later |
| Household sharing | Shared library, rotation and pantry | Later |
| Reminders | “Tonight: lasagne” and thaw-ahead nudges | Later |
| Lunch and breakfast slots | More than one meal per day | Later |
| Rotation nudges | Proposes a rotation change after repeated swaps or skips: “Move it off Mondays?” | Later |
| New recipe recommendations | Suggests recipes from outside the library | Later |
| Two-way Bring! sync | Items ticked in Bring! update the pantry | Later, needs official API access |
| Premium AI | A stronger model (for example Claude) for picture import and pantry scans, without the daily free limit | Later, with login, paid |

Suggested build order: (1) library, rotation, This week and drag-and-drop; (2) URL and picture import with smart tags; (3) pantry with photo scan, shopping list and pantry match; (4) suggestions and Fill my week; (5) Bring! export and beta.

## 4. Weekly rotation

Each weekday holds an ordered list of favourites, and the app serves them in turn: three recipes on Monday means each returns every third week.

- A weekday holds any number of recipes, and a recipe can sit on several weekdays.
- The Week tab is a board with two views: **Week** holds one recipe card per day of the week on show, and **Rotation** shows each weekday’s favourites in serving order.
- The Week view opens on this week and moves back to the first recorded week and ahead without a limit (`meal-rotation-weeks-and-history-feature.md` §4). It shows seven day cards with today highlighted; the week start follows the device locale.
- **Show another recipe**, in a day card’s menu, moves to the next recipe in that day’s list; with only one recipe there it offers the best suggestion instead. It has Undo like every other change.
- **Swap** replaces a day’s recipe when another card is dropped onto it.
- **Skip** marks a day as no cooking and removes it from the shopping list.
- Shuffle, swap and skip change the week on show only. The rotation itself changes in the Rotation view.
- **Rotation hint.** Once a week is over, the board offers a second recipe for one weekday, from today on, that has only one (“… every Wednesday?”). Closing it hides it for good.
- A weekday with no recipes shows as a free day with a suggested recipe (section 7). With suggestions off, it shows a “Drag a favourite here” prompt. A day that is over gets neither: it is an empty row.
- Next week is always visible, pencilled in from the rotation. The user’s planning day (default Saturday) is the day the app nudges: “Next week is pencilled in. Have a look?” (weeks-and-history feature §6).

**Acceptance:** with at least one recipe on each weekday, a new week is fully proposed with zero taps, and no recipe repeats on the same weekday until that day’s list has cycled.

### Drag and drop

Recipe cards are the one thing the user moves around: dragging a card onto a day is how a recipe gets planned.

A **favourites tray** slides up from the bottom of the Week tab and holds every recipe as a compact card. A tray card shows the weekdays it already sits on and stays in the tray after a drop, so one recipe can go onto several days.

| Drag | Drop on | Result | Applies to |
| --- | --- | --- | --- |
| Tray card | A day in This week | Replaces that day’s recipe | This week |
| Day card | Another day in This week | The two days swap; a free day simply takes the card | This week |
| Day card | The Skip zone | The day is skipped and leaves the shopping list | This week |
| Tray card | A weekday in Rotation | Adds the recipe to that weekday | Every week |
| Rotation card | Another place on the same weekday | Changes the serving order | Every week |
| Rotation card | Another weekday | Moves the recipe to that weekday | Every week |
| Rotation card | The Remove zone | Takes the recipe off that weekday | Every week |

- **Pick up.** A long-press lifts a card on touch; a mouse drag lifts it at once. The lifted card grows slightly, casts a shadow and gives a haptic tick.
- **While dragging.** Valid targets highlight, neighbouring cards slide apart to show the landing spot, and the tray collapses so the whole board is visible. Holding a card near the top or bottom edge scrolls the board.
- **Drop.** The card settles into place with a second haptic tick. A drop outside any target sends the card back and changes nothing.
- **Skip and Remove zone.** One drop zone appears at the bottom of the screen during a drag, labelled Skip in This week and Remove in Rotation.
- **Undo.** Every drop shows an Undo toast for 5 seconds.
- **Never destructive.** Dragging changes where a recipe is planned; it never deletes the recipe from the library.
- **Rotation order.** A recipe that only moved to another day counts as served. One that was replaced or skipped stays next in line for its weekday.
- **Tap alternative.** Every drag has one: a day card’s menu offers Move or swap, No cooking this day and Take off the plan (grouped as Cook, Move and Not this day), and the weekday chips on the recipe’s detail screen still work. This follows WCAG 2.2 success criterion 2.5.7 (Dragging Movements, Level AA), which asks for a simple pointer alternative to any drag.
- **Assistive tech.** Screen readers announce the pick-up, the current target and the result (“Lasagne moved to Thursday”). With a hardware keyboard, Space lifts and drops, arrow keys move and Escape cancels.
- **Reduced motion.** Lift and settle animations switch off and cards move instantly.
- **First run.** An empty board opens with the tray up and one line of copy: “Drag a favourite onto a day.”

**Acceptance (starting targets):** four of five first-time testers plan a day by dragging without a hint, and fewer than 5% of drops are undone within 5 seconds.

## 5. Recipe import

Both import paths end on the same review screen, where every field can be corrected before saving.

**From a URL**

- Entry points: paste a link in the app, or share a page to the app from the browser. Sharing into a web app works on Android only. On iOS the user pastes the link.
- When Add recipe opens with a link on the clipboard, the first choice reads “From this link” with the site name, and one tap imports it. The browser may ask for clipboard access (iOS shows its Paste button). A refused read, or a link already in the library, keeps “From a link”.
- The app reads the page’s schema.org Recipe data (JSON-LD or microdata) first and falls back to AI extraction of the page text when none exists.
- Captured fields: title, picture, servings, ingredients, steps, total time and the source link.

**From a picture**

- Entry points: camera or photo library, up to four images per recipe, since ingredients and method often sit on different pages.
- A vision model extracts the same fields from printed pages, screenshots and handwritten cards (best effort).
- Low-confidence fields are highlighted on the review screen, and the original picture stays attached to the recipe.

**Both paths**

- Each ingredient line is split into quantity, unit, item and note: “2 tbsp olive oil, extra virgin” becomes 2 · tbsp · olive oil · extra virgin.
- A line that cannot be parsed is kept as raw text, never dropped.
- A section heading such as “For the sauce:” is not an ingredient line. A short line that ends with a colon and has no digit is a heading. The lines after it keep it as their group. The recipe screen shows the heading above the group, and the review screen lets the user edit it. Headings do not reach the shopping list or the Bring! export.
- Changing servings on the review screen scales the amounts.
- Imported recipes are stored for personal use with their source link.

**Starter recipes and recipe ideas**

- The last onboarding step lists seven starter dinners in the app language, one for each weekday, sized to the default time budgets and spread over stove, oven, air fryer and slow cooker. All are ticked; the user unticks what they do not want. The ticked ones are saved and put on their weekday in the rotation. The first week gets them from today on; an earlier day stays free. Skip saves none; an empty Recipes tab offers them later.
- Every starter ingredient links to a catalog item on the device, so the shopping list works without an AI call.
- When the library uses two or more appliances, the Recipes tab shows a filter by appliance above the grid.
- Add recipe offers “Find recipe ideas”: one recommended site per language (BBC Good Food in English, Chefkoch in German), both with schema.org recipe data, and a collection page for each appliance.
- The ideas sheet has an “Import copied link” button. One tap reads the clipboard. With a link, the link import starts at once. When the library holds this link already, the app opens that recipe and does not import again (a share from Android does the same). Without a link, or when the browser refuses the read, the sheet says “No link copied. Copy the recipe's link first.” The button shows only where the browser can read the clipboard.
- The ideas sheet has a hint. On Android it says: tap Share, then Meal Chaser, and the recipe opens in the app, ready to import. Android browsers show the app in the Share list because it is a share target (§5). On other platforms the hint says: copy the link, then tap “Import copied link”.

**Acceptance (starting targets):** 85% of URL imports and 70% of picture imports save with no edits to the ingredient list; median processing time under 10 seconds.

## 6. Pantry and shopping list

The pantry is deliberately coarse: every item is either in stock or out, with no quantities.

**Pantry**

- Onboarding offers about 30 staples. The common ones, such as salt, oil, pasta and rice, come first and are ticked. The unusual ones come last and are not ticked. The user changes the ticks, or scans their shelves instead. Skip in onboarding leaves the pantry empty; the Pantry tab offers the staples later.
- Staples count as in stock until marked out.
- Ingredient names map to one canonical item (“extra virgin olive oil” maps to olive oil), and a manual link is remembered.
- Items marked out sort to the top of the pantry screen.
- An item that is out can be removed from the pantry, with Undo for 5 seconds. An own item that no recipe, correction or list uses is then deleted.
- English item names are British (courgette, chilli, tinned tomatoes). The American names are synonyms.

**Pantry check**

- Before the list is built, the app shows only the week’s ingredients that match pantry items and asks “Still got these?”. The sheet names the first and the last day it shops for.
- Each item has one “We’re out” button. An item that is not marked counts as still at home. Everything unmatched goes straight to the list.
- A photo can answer the check: items a scan finds are marked “Seen in your photo” and count as at home, and the rest stay as they are.

**Shopping list**

- Scope: 1 to 8 weeks as the user picks. On the current week, the sheet starts with the number set in Settings: 1, 2, 3 or 4 weeks, default 2 (this week and next week; owner’s decision of 24 December 2026). Opened from an upcoming week, it starts with 1 (weeks-and-history feature §5). Building a list fixes the days of its weeks.
- Contents: the ingredients of all planned days, minus items in stock. In the current week, days before today do not count.
- The same item across recipes merges into one line. Quantities add up when units are compatible (200 g + 300 g = 500 g) and stay side by side when not (1 tin + 400 g).
- Lines are grouped by aisle and show which recipes need them.
- Items can be added, removed and ticked in the app, so the list works without Bring!. A typed item keeps its amount and shares one line with a planned item. A tick goes away when the need grows. Open typed items move to the new list when the week changes.
- Marking the shop as done sets bought pantry items back to in stock. When no line is ticked (the shop was ticked off in Bring!), the same button reads "Mark all as bought" and does this for every line. A bought line with no pantry item stays off the list until another recipe or an added week needs it. The toast has Undo for 5 seconds: the lines, their ticks and the pantry states come back.

### Pantry photo scan

A photo of a shelf, cupboard or fridge fills the pantry without typing: the app lists what it recognises, and the user confirms.

1. The user taps Scan on the Pantry tab and takes up to six photos, or picks them from the photo library.
2. A vision model reads labels and recognises loose produce, then links each find to a canonical item (section 7).
3. A review screen lists the finds, all unselected. Confident finds come first, with items the user’s recipes use listed first; uncertain finds sit below. (Decided 20 December 2026: on the test set only 59–60% of confident finds were correct. Pre-selection returns when a model reaches the acceptance target below.)
4. The user ticks or unticks, adds anything missed and confirms. Confirmed items become in stock.

- **Scan only adds.** A scan sets items to in stock. An item the photo does not show keeps its state, because it may sit behind something else.
- **Presence, not amount.** The scan does not judge quantity or freshness, in line with the in stock / out pantry.
- **Nothing changes unseen.** The pantry updates only after the user confirms the review screen.
- **Food only.** Anything that is not food or drink is ignored.
- **Entry points.** The Pantry tab, onboarding (instead of picking staples) and the weekly pantry check.
- **Capture tip.** The camera screen shows one line of guidance: doors open, labels facing forward, lights on.
- **Photos are not kept.** Photos are sent for recognition, deleted after processing and never stored in the app. A notice says so before the first scan.
- **Needs a connection.** A scan does not work offline; the manual list always does.

**Acceptance (starting targets):** on a test set of 100 real pantry and fridge photos, 90% of pre-selected items are correct, and a three-photo scan returns in under 15 seconds.

## 7. AI recommendations and matching

The app suggests which recipe fits which day and shows how much of each recipe is already at home; it suggests, and the user decides.

**What the user sees**

| Feature | Where | What it does |
| --- | --- | --- |
| Smart tags | Recipe card and detail screen | Labels each recipe at import with dish type, main ingredient, cuisine, effort (quick, normal, slow) and appliance (stove, oven, air fryer, slow cooker, pressure cooker, grill, no cooking). Tags can be edited. |
| Suggested day | Save confirmation; board during a drag | Names the weekday a recipe fits best, with one reason. While a card is dragged, the best-fitting day carries a small star. |
| Suggested recipe | Free days in This week, from today on; top of the tray | Puts a ghost card on each free day and marks the three best fits in the tray. A tap accepts; dropping any other card overrides. |
| Fill my week | Week tab, when a day from today on is free | Fills every free day from today on in one tap. Cards the user placed are never moved, and Undo all restores the board. |
| Pantry match | Every recipe card | Shows coverage such as “7 of 9 at home” and lets the tray sort by it. |

**How a suggestion is scored**

Each recipe gets a fit score for each day, computed on the device from seven factors.

| Factor | Rewards | Signal |
| --- | --- | --- |
| Effort fit | Quick recipes on busy days | Recipe effort against the day’s time budget. A slow-cooker recipe cooks unattended: it fits every day and best a busy one |
| Variety | No repeat of main ingredient or dish type on neighbouring days | Tags of the recipes planned around it |
| Pantry match | Recipes that need little shopping | Share of ingredients in stock |
| Shared fresh ingredients | Using up what another planned recipe leaves over | Overlap of perishable items within the week |
| Time since cooked | Favourites that have not come round lately | Days since last cooked, from history |
| Habit | What this household accepts on this weekday | Past accepts, swaps and skips, and how often history shows the recipe cooked on this weekday |
| Balance (later release) | Recipes that raise the week score or meet an open check | Nutrition of the recipe against the rest of the week. See `meal-rotation-nutrition-feature.md` §8 |

- Each weekday has a time budget of quick, normal or slow, set with seven chips in onboarding or settings. Defaults (decided 18 December 2026): Monday to Thursday quick, Friday normal, Saturday and Sunday slow.
- Every suggestion shows one reason taken from its strongest factor: “Quick for a busy Wednesday” or “Uses the rest of Monday’s spinach”.
- No recipe is suggested twice in one week. If the library holds fewer recipes than there are free days, the remaining days stay free.
- With no history yet, the score uses effort fit, variety and pantry match only.
- Factor weights are tuned in beta.

**Ingredient matching**

Pantry match, the pantry check and the shopping list all depend on linking each ingredient line to the right item.

- At save, the on-device matcher links each ingredient line to a canonical item across synonyms, plurals, brands and languages: “passata”, “strained tomatoes” and “passierte Tomaten” are one item. A variety, cut or shape links to its catalog item when the catalog has no closer one, as the catalog's synonyms do: “pork shoulder” is pork, “farfalle” is pasta. Only the lines it cannot link go to the AI. If the AI call fails or times out, or the device is offline, those lines stay unmatched.
- Each link carries a confidence. Below the threshold the line stays unmatched and goes onto the shopping list as written.
- Precision comes before coverage, because a wrong link can hide an item the user needs to buy.
- The weekly pantry check shows every matched item for confirmation, and a manual correction applies to all recipes. A correction for a tin or jar line does not change the fresh item, and the reverse.
- Pantry match counts in-stock items against all ingredient lines; unmatched lines count as missing.

**Rules**

- **Suggest, never decide.** Nothing changes on the board or in the rotation without a tap or a drop. The weekly proposal still follows the rotation order. The one exception is balanced order, an opt-in setting of the nutrition feature: it may take a weekday’s favourites out of their listed order, and each favourite still comes up once per round.
- **Saving a recipe can call the AI.** Before the first save online, a notice says what is sent. A switch in Settings turns this off; the user can still tap “Match ingredients again” (owner’s decision of 28 December 2026).
- **AI runs only on demand.** The model is called at import, for tags and for ingredient lines the device cannot link, on a pantry scan, and when the user taps “Match ingredients again” on a recipe with unlinked lines (the same link call, for the lines that are still not linked; nutrition spec §6). Scoring runs on the device, so suggestions appear at once, work offline and add no cost per suggestion.
- **History stays on the device.** The stored pantry state and cooking history are never sent to an AI model. The model sees only recipe text and pictures at import, the title and ingredients at save, and pantry photos during a scan.
- **Dismissals count.** Dismissing a suggestion lowers that recipe-and-day pairing.
- **Off switch.** With suggestions switched off, the app behaves as described in section 4.

**Acceptance (starting targets):** 95% of automatic ingredient links are correct on a labelled set of 500 lines, and suggestions render in under 200 ms.

## 8. Bring! integration

The MVP exports one way through Bring!’s official recipe-import link; direct list sync is left out because the libraries that do it rely on an unofficial API.

**How the import link works.** Bring!’s import integration reads recipe pages that carry schema.org or JSON-LD recipe data. A deeplink hands Bring! the address of a public page, Bring!’s server fetches it, and the Bring! app offers the ingredients for a shopping list:

```
https://api.getbring.com/rest/bringrecipes/deeplink?url=<encoded page URL>&source=web&baseQuantity=<servings>&requestedQuantity=<servings>
```

**Design for the MVP**

1. On Send to Bring!, the app sends the week’s missing items to the backend. The backend returns a signed page address that carries the items themselves, compressed, with a timestamp and an HMAC signature. Nothing is stored.
2. The app opens the deeplink with that page’s address.
3. Bring! fetches the address. The backend checks the signature and the age and renders a page carrying one schema.org Recipe named after the week, for example “Week of 21 December”.
4. The user reviews the items and adds them to a list inside Bring!.

**Requirements**

- The page address is signed by the backend, expires 60 minutes after signing and is excluded from search indexing. An unsigned, altered or expired address returns an error page, so the backend cannot be used to host arbitrary content.
- Bring! may reject long page addresses; test the longest expected week list before build. Fallback: store the page in Cloudflare KV with a 60-minute expiry and put a random token in the address. KV is storage, so it needs approval first.
- The page contains only item names and amounts, no personal data.
- The page’s recipe data includes a title, an author and ingredients, which Bring!’s integration check treats as mandatory. A picture and amounts are strongly recommended.
- Ingredient lines are written as “amount unit item” in the language of the user’s Bring! list, so Bring! can separate item from amount.
- Quantities are merged before export. A Mealie user reported in 2023 that Bring! joins amounts as text when the same item arrives from several recipes.
- `baseQuantity` and `requestedQuantity` carry the same value, so Bring! does not rescale the merged amounts.
- A single recipe can also be sent to Bring! from its detail screen.
- The app cannot tell whether Bring! opened. The in-app list always stays usable and can be copied as text. A failed export request names its cause (no connection or a server error); it does not guess that Bring! is missing.

**Why no direct sync.** Libraries that read and write Bring! lists, such as bring-api, describe themselves as unofficial and sign in with the user’s Bring! email and password. Home Assistant’s Bring! integration needs the same credentials, and users who signed up with Apple or Google must set a password first. Storing those credentials is a security liability, and an unofficial endpoint can change without notice.

## 9. Screens and UI principles

Four tabs carry the whole app. The look, components and motion are defined in the UI/UX design document (meal-rotation-design-document.html).

| Screen | Shows | Primary action |
| --- | --- | --- |
| Week | A board of seven days with recipe cards, a Week / Rotation switch, arrows and swipe between weeks, the favourites tray and a suggestion on each free day | Shop |
| Recipes | Grid of favourites; the detail view has seven weekday chips | Add recipe (link, picture or typed) |
| Pantry | One searchable list with in stock / out toggles and a Scan button | Toggle an item |
| List | Missing items grouped by aisle | Send to Bring! |

- **One primary action per screen.**
- **Drag first, tap always works.** A recipe is planned by dragging its card onto a day, and every drag has a tap alternative.
- **Three gestures on a card.** Tap opens the recipe, the menu button lists the actions, and a long-press lifts the card for dragging. Only today’s dinner has a tick.
- **Playful, not noisy.** A colour per weekday, cards that lift and settle with a haptic tick, a shuffle animation under 300 ms, and friendly empty states. Motion switches off when the device asks for reduced motion.
- **Quiet suggestions.** One ghost card per free day and one reason per suggestion; nothing moves without a tap or a drop.
- **Short, warm copy.** “Still got these?” rather than “Confirm inventory”.
- **No account.** Data lives on the device. Sign-in is a later feature, added only once the app is polished and feature complete; sharing depends on it.
- **Offline for the basics.** Week, recipes and list work offline; imports, pantry scans and the Bring! export need a connection.
- **Fast first run.** Import one recipe, drag it onto a day, and the first day is planned in under two minutes.

## 10. Data model

| Object | Purpose | Key fields |
| --- | --- | --- |
| Recipe | A saved favourite | title, image, servings, steps, totalTime, sourceUrl, sourceType (url, picture, manual), tags (dishType, mainIngredient, cuisine, effort, device) |
| IngredientLine | One ingredient of a recipe | recipeId, rawText (always kept), quantity, unit, itemId, matchConfidence, note, group (the section heading the line sits under) |
| Item | Canonical grocery item shared by ingredients, pantry and list | name, aisle, synonyms |
| RotationSlot | One weekday’s ordered favourites | weekday, recipeIds, pointer to the next recipe, servedOutOfTurn |
| DayProfile | A weekday’s time budget | weekday, timeBudget (quick, normal, slow) |
| WeekPlan | The concrete plan for one week | weekStart, stage (upcoming, current, past), reviewedOn, noRecord; per day: recipeId, status (planned, skipped, cooked, notCooked, other), cookedInstead, titleAtTheTime |
| SuggestionFeedback | What the user did with a suggestion | weekStart, weekday, recipeId, outcome (accepted, dismissed, replaced, skipped, swapped) |
| PantryItem | What is at home | itemId, state (in stock, out), isStaple, source (staple, manual, scan), updatedAt |
| PantryScan | One photo scan and its result; photos are not stored | scannedAt, photoCount; per find: itemId, confidence, confirmed |
| ShoppingList | The missing items for one or more weeks | weekStart, weeks, exportedAt; per line: itemId, quantity, unit, recipeIds, checked, origin (auto, manual) |
| CookedBatch | One cooking session of one recipe | recipeId, title, cookedOn, portionsCooked, weekStart, weekday |
| Leftover | The portions of a batch in one place | batchId, recipeId, title, place (fridge, freezer, kitchen), portionsLeft, cookedOn, storedOn, thawedOn, eatBy, guidanceEatBy, eatByOrigin (guidance, recipe, user), closedAt, closedBy (eaten, thrown) |

CookedBatch and Leftover come from the leftovers feature (`meal-rotation-leftovers-feature.md` §11). It also adds storage traits to Recipe (freezable, keepsAtRoomTemp, roomTempDays, containsCookedRice, storageNote) and leftoverId, portionsPlanned, portionsTaken and batchMultiplier to a WeekPlan day. A day holds a leftover when leftoverId is set. There is no stored kind field.

The weeks-and-history feature (`meal-rotation-weeks-and-history-feature.md` §10) adds stage, reviewedOn and noRecord to WeekPlan, cookedInstead and titleAtTheTime to a day, the statuses notCooked and other, and servedOutOfTurn to RotationSlot. The outcome of a past day is derived from its status: a planned recipe on a day before today counts as cooked (changed by the owner on 24 December 2026), a planned leftover day stays Unconfirmed and shows as Planned; the rotation moves on regardless. Forecast days of upcoming weeks are computed, not stored; a stored day of an upcoming week is a fixed day. Away dates are stored as fixed skipped days.

A small backend covers three jobs: fetching and parsing recipe pages, running the AI model for recipe pictures, pantry scans, tags and ingredient links, and hosting the temporary Bring! export page. Everything else, including suggestion scoring, runs on the device. The PWA and the backend are deployed on Cloudflare, and the backend runs as Workers. The backend is stateless: no database, no user accounts, no stored user data.

### Backup and restore

Settings has a Backup section: Save a backup, Restore a backup, and the date of the last backup (Settings field lastBackupAt).

- A backup is one JSON file: format marker `meal-chaser-backup`, format version, database schema version, date, and every table. Recipe pictures are base64 with their type. The file stays with the user; no server is involved.
- Saving downloads the file. An installed app on iOS uses the share sheet. The date is recorded only after a save that did not fail and was not cancelled.
- Restore replaces all data. The app checks the whole file first: marker, versions, tables, keys, row shape and size (300 MB at most). It refuses a file from a newer version and brings an older one up to date. A link with a script scheme is dropped.
- The app asks for confirmation with the file’s date and recipe count, writes everything in one transaction (a failure keeps the old data), then reloads.

## 11. Success metrics

These targets are proposals to validate in beta, not benchmarks.

| Metric | Starting target |
| --- | --- |
| New users who save 3 or more recipes and assign a weekday on day one | 50% |
| Median time to plan a week | Under 60 seconds |
| Drops undone within 5 seconds, a proxy for accidental drags | Under 5% |
| Weekly active users who complete Shop | 60% |
| Shown suggestions that are accepted | 40% |
| Auto-filled cards still in place at Shop | 70% |
| New users who complete a pantry scan in their first week | 40% |
| Completed shopping lists sent to Bring! | 70% |
| URL imports saved without ingredient edits | 85% |
| Week-4 retention | 30% |

## 12. Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Bring! changes or withdraws the import link | Export stops working | In-app list and copy-as-text fallback; a daily automated check of the link |
| Ingredient parsing errors | Wrong shopping list, lost trust | Review screen, raw text kept, corrections remembered |
| Dragging conflicts with scrolling on small screens | Accidental moves, frustration | Long-press pick-up, Undo on every drop, tap alternative, undo rate tracked |
| A wrong ingredient link marks a needed item as in stock | Item missing at cooking time | High confidence threshold, weekly pantry check confirms links, corrections remembered |
| Suggestions feel pushy or random | Users ignore or disable them | One suggestion per free day, a reason on each, dismissals lower the score, off switch |
| A pantry scan misses or misreads items | Wrong pantry state, lost trust | Review before saving, scan only adds, uncertain finds unselected, weekly pantry check |
| Pantry photos show the inside of a home | Privacy concern | Notice before the first scan, photos deleted after processing, a provider that does not keep or train on them |
| Pantry goes stale | Items missing at cooking time | Coarse states; the weekly check asks only about relevant items |
| AI cost per import and scan | Cost grows with use | Free tier only at launch: Cloudflare Workers AI's daily free allocation, which stops rather than bills on the Workers Free plan. Structured data and the on-device matcher first, cache by URL in the Cloudflare cache, Cloudflare Turnstile and a per-IP rate limit on every AI request. When the day's allocation is used up, the app says so and manual entry still works. Premium AI comes later with login as a paid feature |
| Imported content is copyrighted | Legal exposure if shared | Personal-use storage with source link; no public sharing in v1 |

## 13. Open questions

Each line states the default this spec assumes.

- [x] **Platform.** Decided 18 December 2026: installable web app (PWA) first, mobile-first; a native app may follow later. No login: all data stays in browser storage on the device. Sharing a page into the app, camera capture and smooth drag-and-drop on touch must be checked on iOS.
- [x] **Hosting and backend.** Decided 18 December 2026: the PWA and the backend run on Cloudflare. No database and no login. Sign-in comes only after the app is polished and feature complete.
- [x] **AI provider.** Decided 18 December 2026: Cloudflare Workers AI on its free daily allocation, so the launch costs nothing per use. A premium AI tier follows later with login, as a paid feature.
- [ ] **Tray and Recipes tab.** Does the favourites tray make the Recipes tab redundant, cutting the app to three tabs? Default: keep both; the tray is a compact view of the same library.
- [ ] **Scoring or model-planned weeks.** Should a language model arrange the whole week instead of the on-device score? Default: on-device scoring; the model runs only at import and on pantry scans.
- [ ] **Smart rotation order.** May suggestions pull one of a weekday’s favourites forward, for example the one with the best pantry match? Default: no; the rotation order stays predictable.
- [ ] **Recipes from outside the library.** Should the app recommend new recipes? Default: not in v1; discovery is out of scope.
- [ ] **Meals per day.** Dinner only, or lunch too? Default: one meal per day.
- [ ] **Pantry depth.** In stock / out only, or quantities? Default: in stock / out.
- [ ] **Scan at launch.** Is the photo scan needed in the MVP, or is the staples list enough for a first version? Default: MVP, because an empty pantry makes pantry match useless.
- [ ] **Recognition on the device.** Could item recognition run on the device, so pantry photos never leave it? Default: server-side model; revisit for privacy and cost.
- [ ] **Sharing.** Single user or household in v1? Default: single user; the household shares the Bring! list.
- [ ] **Bring! access.** Does Bring! Labs offer a partner API for writing to lists, and do its terms allow the import link for generated weekly lists? Default: import link only.
- [x] **Deeplink parameters.** Checked 19 December 2026 against the official Bring! Import developer guide (web-to-app integration page): `url` (required, encoded), `source=web` (required), `baseQuantity` and `requestedQuantity` (optional, default 4) match `worker/bring.ts`. No change.
- [ ] **Languages at launch.** Bring!’s item matching depends on the list language. Default: English and German.
- [ ] **Business model.** Free, one-off purchase or subscription? AI imports and pantry scans carry a per-use cost.
- [x] **Name.** Decided 18 December 2026: “Meal Chaser”, at meal.chaser.page. Web searches on 18 December 2026 found no app with this name. App Store and Google Play searches on 19 December 2026 found no app named Meal Chaser or MealChaser. A TMview search by hand on 19 December 2026 found no trademark for the name.

## Sources

Checked 18 December 2026.

- [Bring! integration check](https://getbring.com/en/integration-check) (official): schema.org / JSON-LD requirement, mandatory and recommended fields.
- [Bring! Import developer guide](https://sites.google.com/getbring.com/bring-import-dev-guide/web-to-app-integration) (official, linked from the page above; not opened while drafting).
- [Mealie features documentation](https://docs.mealie.io/documentation/getting-started/features): Bring! deeplink used as a recipe action.
- [alfstable/rezepte README](https://github.com/alfstable/rezepte): full deeplink format, how Bring! fetches the page, ingredient line format.
- [Mealie discussion #790](https://github.com/mealie-recipes/mealie/discussions/790): user report on quantities joined as text.
- [bring-api on PyPI](https://pypi.org/p/bring-api): unofficial list API, email and password sign-in.
- [Home Assistant Bring! integration](https://home-assistant.io/integrations/bring): email and password requirement.
- [Understanding WCAG 2.2 SC 2.5.7 Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging.html) (W3C): pointer alternative for drag actions.
- [Dinner Regulars: Meal Rotation](https://apps.apple.com/af/app/id6832286959) (App Store) and [OnRotation](https://onrotation.app/): name check.
