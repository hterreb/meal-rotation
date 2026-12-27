# Meal Rotation — feature spec: leftovers and meal prep

Draft v0.3 · 20 December 2026 · extends the product spec (v0.6) · legal review feedback applied · limits per profile set

Leftovers become cards you can plan: each one knows how many portions are left, where they are stored and when to eat them by, and the app suggests a day before they turn.

## 1. Problem and goals

**Problem.** Batch cooking and leftovers save time only if they get eaten. Portions disappear at the back of the fridge, nobody remembers which day they were cooked, and the week plan ignores them, so the household shops and cooks for nights that were already covered.

| Goal | Target |
| --- | --- |
| Log leftovers without effort | Under 10 seconds, from a prompt that appears after cooking |
| Always know what to eat next | One list, sorted by eat-by date |
| Plan leftovers like any dinner | A leftover card can be dragged onto a day |
| Eat them in time | A suggested day on or before the eat-by date |

**Not in scope:** judging whether food is safe (the app repeats published storage guidance; it cannot see, smell or test food), use-by dates of raw ingredients, nutrition, printed labels, and lunch planning. The week still holds one meal per day.

**Depends on:** a Cooked tick on day cards (the status exists in the data model, but the product spec has no control for it yet), suggestions (product spec, section 7), drag and drop (section 4), and per-day servings for cooking a double batch (listed there as Later).

## 2. How it works

1. **Cook.** Mark a day as cooked, or cook a batch straight from a recipe.
2. **Log.** Say how many portions are left and where they go: fridge, freezer or kitchen.
3. **Date.** The app sets an eat-by date from the storage place and the kind of dish.
4. **Eat next.** All leftovers sit in one list, soonest eat-by date first.
5. **Plan.** Drag a leftover onto a day, or accept the app’s suggestion for a day on or before the eat-by date.
6. **Eat.** Portions count down as they are eaten. Anything not eaten in time is flagged to freeze or throw away.

## 3. Terms

| Term | Meaning |
| --- | --- |
| Batch | Everything cooked from one recipe in one go |
| Leftover | The portions of one batch kept in one place |
| Place | Fridge, freezer or kitchen (room temperature) |
| Eat-by date | The last day the app recommends eating a leftover |
| Storage profile | The set of limits the app uses to work out eat-by dates |

## 4. Logging leftovers

- **After cooking.** When a day is marked as cooked, a sheet asks “Any left over?” with a portion stepper starting at 0 and three place chips, Fridge preselected. Dismissing it logs nothing.
- **Cook a batch.** A recipe can be cooked double or triple, from a day card or from the recipe itself. The shopping list scales the ingredients, and the leftover sheet opens with the extra portions filled in.
- **Add by hand.** The Leftovers view has an Add button: recipe or typed name, portions, cooked date and place.
- **Portions.** Whole numbers from 1 to 20.
- **Split storage.** One batch can go to several places, for example 2 portions in the fridge and 4 in the freezer. Each place becomes its own leftover.
- **Cooked date.** Defaults to today and can be set up to 7 days back. If that already puts the leftover past its eat-by date, the app says so at once.

**Acceptance:** from the after-cooking sheet, the common case takes two taps: set the portions, then Save.

## 5. Storage places

| Place | For | Eat-by rule | Moves allowed |
| --- | --- | --- | --- |
| Fridge | Any cooked dish | Cooked date plus the fridge limit of the storage profile | To the freezer, until the eat-by date |
| Freezer | Any dish not marked “does not freeze well” | No eat-by date; “best within” the profile’s freezer months (2 to 4) for quality | To the fridge for thawing. Eat-by becomes thaw date plus the profile’s thawed limit (1 to 3 days). Not back to the freezer. |
| Kitchen | Only recipes marked “keeps at room temperature”, such as bread, cakes and granola | Days stated by the recipe, or set by the user | To the fridge or freezer, until the eat-by date |

- **Cooked dishes do not live in the kitchen.** For every other recipe the Kitchen chip is disabled, with the line “Put it in the fridge or freezer within 2 hours. Cooked food shouldn’t stay out longer.”
- **Freezable.** At import, AI marks whether a dish freezes well (yes, no, unknown), using the recipe’s own notes where it has them. The user can change it. Unknown dishes can be frozen, with the note “Not every dish freezes well.”
- **Thaw ahead.** A frozen leftover planned on a day shows “Move to the fridge” on the evening before.
- **Reheating.** Every leftover carries one fixed line: “Reheat until steaming hot, and only once.”

## 6. Eat-by dates

The app works out eat-by dates from a storage profile and never claims that food is safe.

**Profiles.** Each profile follows the guidance of its own countries (decided 19 and 20 December 2026). Normal is the default. Where a source gives a range, the table uses its lower end. Where a country gives no figure, the cell names the closest figure used.

| Situation | Strict (UK) | Normal (Germany, Switzerland) | Relaxed (United States) |
| --- | --- | --- | --- |
| Cooked dish in the fridge | 2 days. UK Food Standards Agency: within 48 hours | 3 days. Verbraucherzentrale Hessen: 2 to at most 3 days; SRF: at most 3 | 4 days. USDA: 3 to 4 days |
| Dish with cooked rice, in the fridge | 1 day. UK Food Standards Agency and NHS: within 24 hours | 1 day. Verbraucherzentrale NRW: within 24 hours (SRF: at most 2) | 3 days. No US figure for rice: the lower end of USDA’s 3 to 4 days for leftovers in general. Chosen by the product owner on 20 December 2026; UK and German sources say 24 hours. |
| Thawed leftover in the fridge | 1 day. UK Food Standards Agency and NSW Food Authority: within 24 hours of defrosting | 2 days. No German or Swiss figure for thawed food: the lower end of BfR’s 2 to 3 days for cooked meals | 3 days. USDA: 3 to 4 days after thawing in the fridge |
| Leftover in the freezer (quality only) | Best within 2 months. UK Food Standards Agency: meats best within 2 to 3 months (no figure for cooked dishes) | Best within 3 months. Verbraucherzentrale Niedersachsen: home-cooked food 1 to 3 months | Best within 4 months. USDA: 3 to 4 months; safe indefinitely |
| Cooked dish at room temperature | Not stored | Not stored | Not stored |

Room temperature, all profiles: USDA: refrigerate within 2 hours. UK Food Standards Agency: within one to two hours. EFSA, as reported by Öko-Test: within two hours at the latest.

The freezer months are stored on the leftover when it goes in; the rice flag is stored when the rice limit applies. A later change of the profile does not rewrite stored leftovers. Leftovers frozen before 20 December 2026 keep the old 3 months.

**The published guidance differs by country**, which is why the fridge limit is a setting:

- **UK Food Standards Agency:** leftovers within 48 hours, cooked rice within 24 hours, defrosted food within 24 hours and not refrozen.
- **USDA (United States):** 3 to 4 days in the fridge, 3 to 4 months in the freezer for quality, and another 3 to 4 days after thawing in the fridge.
- **Verbraucherzentrale Hessen (Germany):** about 2 to at most 3 days in the fridge.
- **SRF with a food microbiologist (Switzerland):** at most 3 days in the fridge, cooked rice at most 2.
- **NSW Food Authority (Australia):** freeze for up to 3 months, use within 24 hours of defrosting.

**Rules**

- **Counting.** The cooking day is day 0. A dish cooked on Monday with a 2-day limit has the eat-by date Wednesday.
- **Fridge setting.** Settings offer three profiles: Strict (2 fridge days, UK), Normal (3 days, Germany and Switzerland) and Relaxed (4 days, United States). Each shows its days and the guidance behind it, and Settings names the chosen profile’s rice, thawed and freezer limits. The default is Normal. No profile stores a cooked dish at room temperature: the 2-hour rule applies in all three, and the kitchen place stays for dishes the recipe marks as keeping at room temperature (bread, cakes, granola).
- **Rice.** A dish counts as a rice dish when cooked rice is among its ingredients. When the AI is unsure, the shorter limit applies.
- **Recipe notes.** If a recipe states its own storage time, the app shows it but never extends the fridge limit beyond the profile.
- **The user’s own date.** The user can always change the date of a single leftover, stricter or more relaxed. No confirmation is asked. A date other than the guidance is labelled “Your date”, with the guidance date still shown beside it. From then on the user’s date counts everywhere: state, order, planning and suggestions.
- **Wording.** The app says “eat by”, never “safe until”. Tapping an eat-by date shows the limit and its source.
- **Disclaimer.** “Eat-by dates are general guidance, not a guarantee that food is safe. You decide what you eat.” It shows on the detail screen, in the one-time intro and under the fridge setting, and the legal notice has a section on eat-by dates.
- **Doubt.** The detail screen carries the line “When in doubt, throw it out.” The app never offers a smell test as proof: German consumer advice points out that some bacterial toxins cannot be noticed by smell, taste or look and survive reheating.
- **Fridge temperature.** Onboarding for this feature states the assumption once: a fridge at 40 °F (about 4 °C) or colder, the temperature the USDA guidance is based on.

## 7. Eat next

One list answers “what should we eat next?”.

- **Where.** Leftovers have a tab of their own, right after Pantry (decided 19 December 2026, §15). The Pantry tab has no view switch. The same leftovers appear as cards at the top of the favourites tray on the Week tab, so they can be dragged onto days.
- **On the board.** A line above the current week names the open leftover with the soonest eat-by date that is not planned and not past, with “Plan it”. It is hidden while a day already suggests that leftover, and while the week review shows.
- **Order.** Fridge and kitchen leftovers come first, soonest eat-by date first, and the older batch first on a tie. Freezer leftovers follow, oldest first.
- **Row.** Recipe name, portions left, place, the eat-by date as a weekday (“Eat by Wed”) and the days left.
- **Actions.** Ate 1, Move to another place, Plan on a day, Throw away.
- **Still there?** On a leftover’s last day the row asks “Still there?”, so portions that were eaten without logging get cleared.
- **Past eat-by.** These leftovers are never suggested and cannot be planned or moved. They stay in the list until the user clears them, so nothing sits forgotten. Clear all removes several at once.
- **Undo.** Ate 1, Throw away and Clear all show an Undo toast for 5 seconds, in the list and after the detail screen closes. Undo brings back the leftover. A day that was freed stays free.

| State | When | Shown as |
| --- | --- | --- |
| Fresh | 2 or more days left | Days left, no emphasis |
| Eat soon | 1 day left | “Tomorrow at the latest” |
| Last day | Eat-by date is today | “Last day”, at the top of the list |
| Past eat-by | After the eat-by date | “Past eat-by” in the Alert colour, with Throw away |
| Frozen | In the freezer | “In the freezer since 3 Dec”; after the profile’s freezer months, “Quality may have dropped” |

## 8. Planning a leftover on a day

- **Drag.** A leftover card is dragged from the tray onto a day like any recipe card. The card menu offers Plan on a day as the tap alternative.
- **Allowed days.** Only days on or before the eat-by date accept the card. A drop on a later day returns it with “Too late for this one. Eat by Wednesday.” Frozen leftovers can go on any day.
- **Day card.** It shows the recipe with a Leftovers label, the portions and the place, where a cooked dinner shows time and pantry match.
- **Portions.** A planned leftover uses all remaining portions by default. A stepper lowers the number, and the rest stays in the list.
- **Shopping list.** A leftover day adds nothing to the list.
- **Rotation.** The recipe the rotation had proposed for that day stays next in line for its weekday, as for any replaced recipe.
- **Eaten.** Marking the day as eaten takes the planned portions off the leftover. At 0 portions the leftover closes.
- **Changes.** If a planned leftover is eaten early or thrown away, or its day is skipped, the day becomes free and any remaining portions return to the list.

## 9. Suggestions before it turns

“Use it up” is a new suggestion factor that outranks the six in the product spec. Suggestions stay in pencil, and nothing is planned, moved or thrown away without a tap.

For each fridge or kitchen leftover that is not yet planned, soonest eat-by date first:

1. **A free day exists on or before the eat-by date.** The earliest such day gets a pencil card: “Leftover lasagne? Eat by Wednesday.”
2. **No free day exists.** The card on the eat-by day gets a pencil line: “Swap in leftover lasagne? Last day.” Accepting swaps the planned recipe out, and its ingredients leave the shopping list if the list has not been sent yet.
3. **Still unplanned on the last day.** The leftover’s row offers “Freeze today” if the dish freezes well, otherwise “Eat today”.

- **Portions in the reason.** Every suggestion names the portions, for example “2 portions”, so the user can judge whether it feeds everyone.
- **Fill my week.** It places leftovers first, then recipes.
- **From the freezer.** Frozen leftovers are suggested for free days like any recipe, oldest first, with the reason “From the freezer, no cooking”.
- **Notifications, opt-in.** On the morning of the last day: “Last day for lasagne: 2 portions in the fridge.” On the evening before a planned frozen leftover: “Move lasagne to the fridge tonight.”

**Acceptance (starting targets):** 80% of logged portions are eaten or frozen on or before their eat-by date, and 50% of use-it-up suggestions are accepted.

## 10. Design notes

These follow the UI/UX design document.

- **Places** are written as words with a small outline icon, in Ink. No new colours.
- **Leftover cards** are ordinary recipe cards with a Leftovers label. Suggestions for them are pencil cards.
- **Past eat-by** is the one state shown in the Alert colour, because the action behind it is to throw food away.
- **Still to draw:** the place chip, the portion stepper, the leftover row and the Leftovers view.

| Where | Write | Not |
| --- | --- | --- |
| After cooking | Any left over? | Log remaining servings |
| Date on a card | Eat by Wed | Expires 23.12. |
| Drop on a late day | Too late for this one. | Invalid drop target |
| Detail screen | When in doubt, throw it out. | Safe until Wednesday |

## 11. Data model

| Object | Purpose | Key fields |
| --- | --- | --- |
| CookedBatch | One cooking session of one recipe | recipeId, title, cookedOn, portionsCooked, weekDay (optional) |
| Leftover | The portions of a batch in one place | batchId, place (fridge, freezer, kitchen), portionsLeft, storedOn, thawedOn, eatBy, guidanceEatBy, eatByOrigin (guidance, recipe, user) |
| StorageProfile | The limits behind eat-by dates | fridgeDays, riceDays, thawedDays, freezerBestMonths |
| Recipe, added fields | Storage traits of a dish | freezable (yes, no, unknown), keepsAtRoomTemp, roomTempDays, containsCookedRice, storageNote |
| WeekPlan day, added fields | A day that holds a leftover or a batch | leftoverId (a day with a leftoverId is a leftover day; the kind is not stored), portionsPlanned, portionsTaken, batchMultiplier |

The state of a leftover (fresh, eat soon, last day, past eat-by) is computed from eatBy and today’s date. It is never stored.

## 12. Edge cases

| Case | Behaviour |
| --- | --- |
| Leftover logged days late | Eat-by counts from the cooked date. If already past, it is flagged at once. |
| Eat-by date falls in next week | The suggestion appears in next week’s plan |
| Fewer portions than people at the table | The app plans it anyway and shows the portion count. It does not top up with a second recipe. |
| Same recipe cooked twice | Two batches and two rows, each with its own date |
| Recipe deleted while leftovers exist | The leftover keeps its name and dates |
| User away for a week | Past leftovers wait in the list. Clear all removes them. |

## 13. Success metrics

These targets are proposals to validate, not benchmarks.

| Metric | Starting target |
| --- | --- |
| Logged portions eaten or frozen on or before the eat-by date | 80% |
| Use-it-up suggestions accepted | 50% |
| Median time to log a leftover | Under 10 seconds |
| Weekly active households that log at least one leftover a week | 30% |

## 14. Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Users read an eat-by date as a safety guarantee | Someone eats food that has turned | “Eat by” wording, source on tap, Normal default with a Strict profile, disclaimer, “When in doubt, throw it out”, legal review |
| Guidance differs by country | Dates feel wrong or too strict | Fridge setting with labelled sources |
| Leftovers eaten but not logged | The list fills with portions that no longer exist | “Still there?” on the last day, one-tap Ate 1 |
| Logging feels like a chore | The feature goes unused | Prompt only after cooking, default 0, two taps |
| AI misjudges a dish, for example misses the rice | Limit too long | Shorter limit when unsure, traits editable per recipe |
| The fridge is warmer than the guidance assumes | Food turns before its date | Temperature assumption stated once in onboarding |

## 15. Open questions

Each line states the default this spec assumes.

- [x] **Phase.** Built and live since 19 December 2026 (`f58a065` to `360b5e4`).
- [x] **Default profile.** Decided after the legal review: three profiles (Strict, Normal, Relaxed), Normal by default.
- [x] **Full regional profiles.** Decided 19 December 2026: yes. Each profile gets its own rice, thawed and freezer limits from its own guidance (Strict: UK, Normal: Germany and Switzerland, Relaxed: United States). Values set 20 December 2026; see the table in section 6.
- [x] **Legal review.** Done 19 December 2026. Feedback: add a disclaimer, offer a relaxed, a normal and a strict profile, and always let the user change single dates, stricter or more relaxed.
- [x] **Higher-risk households.** Decided 19 December 2026: not in the first version.
- [x] **Lunch.** Decided 19 December 2026: Ate 1 covers it, and lunch slots stay Later.
- [x] **Home of the list.** Decided 19 December 2026: a tab of its own (not the default). Leftovers stay in the tray for dragging onto a day. The "Where" rule in section 7 changes when the tab is built.
- [x] **Photo logging.** Decided 19 December 2026: no.

## Sources

Checked 19 December 2026. The USDA and Öko-Test pages were opened in full; the other figures come from the listed pages as shown in search results.

- [USDA Food Safety and Inspection Service, Leftovers and Food Safety](https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/leftovers-and-food-safety): 2-hour rule, 3 to 4 days in the fridge, 3 to 4 months in the freezer, thawing, fridge at 40 °F.
- [UK Food Standards Agency, How to chill, freeze and defrost food safely](https://www.gov.uk/government/publications/how-to-chill-freeze-and-defrost-food-safely/how-to-chill-freeze-and-defrost-food-safely): leftovers within 48 hours.
- [UK Food Standards Agency, Home food fact checker](https://www.gov.uk/government/publications/home-food-fact-checker/home-food-fact-checker): cooked rice in the fridge within 24 hours. (Replaces the leftovers and bulk-cooking PDF, which returned 404 on 20 December 2026.)
- [NHS, Starchy foods and carbohydrates](https://www.nhs.uk/live-well/eat-well/food-types/starchy-foods-and-carbohydrates/): eat cooked rice within 24 hours.
- UK Food Standards Agency, freezing and defrosting (https://www.food.gov.uk/print/pdf/node/288, returned 404 on 20 December 2026): chill within one to two hours, do not refreeze, reheat until steaming hot. The live page “How to chill, freeze and defrost food safely” above has the 24-hour defrost rule and the freezer quality times.
- [UK Food Standards Agency, freezing explained](https://www.food.gov.uk/news-updates/campaigns-0/germwatch/science-fsw/freezing): reheat only once.
- [NSW Food Authority, Leftovers](https://www.foodauthority.nsw.gov.au/consumer/food-extra-care/leftovers): freeze up to 3 months, use within 24 hours of defrosting.
- [Öko-Test, quoting Verbraucherzentrale Hessen and EFSA](https://www.oekotest.de/essen-trinken/es-ist-noch-suppe-da-aber-wie-lang-kann-man-sie-wirklich-essen_602118_1.html) (2 November 2026): 2 to at most 3 days, chill within two hours, toxins not detectable by smell.
- [SRF, Wie lange sind Essensreste haltbar?](https://www.srf.ch/wissen/gesundheit/foodwaste-vermeiden-wie-lange-sind-essensreste-haltbar): at most 3 days, rice at most 2.
- [Verbraucherzentrale NRW, Mikrowelle richtig nutzen](https://www.verbraucherzentrale.nrw/aufwaermen): cooked rice in the fridge, used within 24 hours.
- [BfR, Vorkochen für mehrere Tage](https://www.bfr.bund.de/fragen-und-antworten/thema/vorkochen-fuer-mehrere-tage/) (8 July 2025): heated meals within 2 to 3 days or frozen; thaw in the fridge.
- [Verbraucherzentrale Niedersachsen, Einfrieren und Auftauen](https://www.verbraucherzentrale-niedersachsen.de/wissen/lebensmittel/gesund-ernaehren/tipps-und-tricks-beim-einfrieren-und-auftauen-120371): home-cooked food 1 to 3 months at minus 18 °C.
- [USDA FSIS, Freezing and Food Safety](https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/freezing-and-food-safety): freezer times are for quality only; frozen food stays safe indefinitely.
