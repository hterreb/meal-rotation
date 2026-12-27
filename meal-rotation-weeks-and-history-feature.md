# Meal Rotation — feature spec: weeks ahead and history

Draft v0.2 · 19 December 2026 · extends the product spec (v0.7) · open questions of §14 decided 19 December 2026

The week board moves through time: upcoming weeks are pencilled in from the rotation and can be fixed day by day, and past weeks stay on record with what was planned and what was actually cooked.

## 1. Problem and goals

**Problem.** The app only knows the current week. A household cannot plan around a holiday or guests three weeks away, cannot see when a favourite comes round again, and cannot look back to answer “when did we last have this?” or “what did we eat that good week in November?”.

| Goal | Target |
| --- | --- |
| See ahead | Any upcoming week opens by swiping, already filled from the rotation |
| Decide ahead | A future day can be fixed, and it stays put when everything around it shifts |
| Look back | Every past week shows what was planned and what was cooked |
| Keep the record honest without effort | Nothing to do for a week that went to plan; one question a week |

**Not in scope:** a month calendar as the main view (the week stays the unit), nutrition or cost reports, seasonal or alternating rotations, and history shared across devices, which arrives with household sharing.

**Depends on:** the weekly rotation and drag and drop (product spec, section 4), suggestions (section 7), and the Cooked tick on day cards that the leftovers feature also needs.

## 2. How it works

1. **Look ahead.** Swipe the week board to next week and beyond. Each upcoming week is already filled in from the rotation.
2. **Fix what matters.** Drag a recipe onto a future day, skip it or mark dates as away. Fixed days stay, and everything else keeps following the rotation.
3. **Start the week.** When a week begins, its plan stops shifting.
4. **Cook.** Tick days as cooked during the week, or do nothing: a planned recipe counts as cooked once its day is over.
5. **Check.** After the week ends, the app asks once whether last week is right and whether anything is left over.
6. **Look back.** Past weeks stay on the board, and every recipe shows when it was last cooked.

## 3. Terms

| Term | Meaning |
| --- | --- |
| Forecast day | A future day filled in from the rotation. It can still change. |
| Fixed day | A future day the user has decided. It does not change by itself. |
| Horizon | None. The board goes as far ahead as the user wants, and upcoming weeks are computed when shown |
| Outcome | What happened on a past day, for example cooked or not cooked |
| Week review | The one question after a week ends |

## 4. Moving between weeks

- **Swipe or arrows.** A sideways swipe on the board, or the arrows beside the dates, moves one week back or forward.
- **Title.** The board is titled This week, Next week or Last week. Any other week is titled by its distance, for example “In 2 weeks” or “3 weeks ago”. The dates, for example “4 to 10 Jan”, are always on the line below the title.
- **Back to now.** Away from the current week, a This week button returns in one tap. It sits on the same line as the dates, so the header keeps its height. On a phone it is a compact icon button.
- **View switch.** The switch on the Week tab reads Week and Rotation, because the first view is no longer only this week.
- **Weeks overview.** Tapping the title opens a list of weeks: past weeks above, the current week marked, upcoming weeks below. Each row shows the dates, seven small pictures under the seven magnets, and a one-line summary such as “5 cooked, 1 skipped, 1 leftovers”. A tap opens that week.
- **Range.** The board goes back to the first recorded week and ahead without a limit.
- **Across weeks.** Holding a dragged card at the left or right edge of the screen flips to the neighbouring week, so a card can move to another week. The card menu offers Move to another week as the tap alternative.

**Acceptance:** next week opens in under 300 ms with all seven days filled, without a connection.

## 5. Planning ahead

Upcoming weeks are filled in from the rotation, and only what the user fixes is stored.

**Forecast**

- Each weekday continues its list in order: the recipe after this week’s comes next week, the one after that the week after. The one exception is balanced order, an opt-in setting of the nutrition feature (`meal-rotation-nutrition-feature.md` §8): it may take a weekday’s favourites out of their listed order.
- A forecast changes when the rotation changes, or when an earlier day is fixed to something else.
- No recipe is lost. One that gets displaced stays next in line for its weekday, as in the product spec.
- A recipe served out of turn, for example by a shuffle, skips its next turn, so it does not come round twice in a row.
- The current week and the past never change by themselves.

Example: Monday’s list is lasagne, shepherd’s pie, veg curry, and this Monday was lasagne.

| Monday | Forecast | After next Monday is marked as away |
| --- | --- | --- |
| Next week | Shepherd’s pie | Skipped |
| In 2 weeks | Veg curry | Shepherd’s pie |
| In 3 weeks | Lasagne | Veg curry |

**Fixing a day**

- **Any change fixes it.** Dropping a card on a future day, swapping it with another day, shuffling it, skipping it, or planning a leftover or a double batch on it all make it a fixed day.
- **Keep on this day.** The card menu can also fix the forecast recipe exactly where it is.
- **Let it move again.** The same menu releases a fixed day, which returns to the forecast.
- **Away.** A range of dates can be marked as away (“We’re away…”) from the card menu or the weeks overview. Every day in the range is skipped, and the rotation picks up where it stopped.
- **Whole week.** The week’s own menu offers Keep this week as it is and Let it move again for all seven days at once.

**Suggestions**

- **Near weeks only.** Suggestions for free days appear in the current week (from today on) and next week. Further out, pantry and leftovers say nothing useful yet, so a free day simply reads “Free day”.
- **Fill my week.** It never fills a day that is over, and the button hides when no free day is left from today on. It works on any upcoming week. Beyond next week it uses effort fit, variety and time since cooked only.
- **Week boundary.** Variety looks across it: Sunday and the following Monday count as neighbours.

**Shopping**

- **Weeks per list.** The user picks how many weeks a list covers, 1 to 8, starting this week or next week. On the current week, the start value is a setting: 1, 2, 3 or 4 weeks, default 2, which is this week and next week (owner’s decision of 24 December 2026). From an upcoming week, the start value is 1.
- **A list fixes its week.** Building a list for a week fixes every day in it, so the plan cannot shift under food already bought.
- **List for several weeks.** It merges items across its weeks and goes to Bring! as one list named after its dates.

**Leftovers and batches**

- A frozen leftover can be planned on any upcoming day up to its last good day, and its thaw reminder follows it.
- A double batch can be fixed on a future day. Its extra ingredients join that week’s list.

**Acceptance:** fixing a day never changes another fixed day, the current week or the past, and after any change every recipe is still in its weekday’s queue.

## 6. When a week starts and ends

| Stage | What it holds | What can change |
| --- | --- | --- |
| Upcoming | Forecast days and fixed days | Everything |
| Current | Fixed days only. On the first day of the week, the remaining forecast days are fixed as they stand. | Everything, but only by the user |
| Past | The plan as it stood, plus an outcome for each day | Outcomes, for 4 weeks. The plan itself, never. |

- **Planning day.** The planning day (default Saturday) no longer reveals next week, which is always visible. It becomes the day the app nudges: “Next week is pencilled in. Have a look?”
- **Unopened weeks.** A week in which the app was never opened is recorded as No record. It does not advance the rotation, so the household picks up where it left off.

## 7. History

Every past week keeps two things for each day: what was planned and what happened.

| Outcome | Meaning | How it is set |
| --- | --- | --- |
| Cooked | The planned dinner was made | The Cooked tick, or by itself: a planned recipe on a day that is over |
| Leftovers eaten | The planned leftover was eaten | Marking the day as eaten |
| Something else | A different dinner replaced the plan | Day menu, with an optional recipe or typed name |
| Not cooked | The plan did not happen and nothing was recorded instead | Unticking the day, or the day menu |
| Skipped | The day was skipped in advance | Skip or Away |
| Unconfirmed | A leftover was planned and nobody said it was eaten | The default for a past leftover day, until it is ticked |

- **Assumed cooked.** A planned recipe on a day that is over counts as cooked everywhere: the week summary, recipe history, Time since cooked, Habit, the week score and suggestions. Nothing is rewritten in storage, so the day can still be set to Not cooked or Something else. It does not apply to today, to a No record week or to a day before the first recorded day (which the first week leaves empty). The owner changed this on 24 December 2026; until then such a day was Unconfirmed and did not count as cooked.
- **Leftover days are not assumed.** Portions and food safety depend on them. A past planned leftover day stays Unconfirmed, is shown and summed up as Planned, and takes no portions off until it is ticked as eaten.
- **Week review.** The first time the app opens in a new week, a card on the board asks “Is last week right?”, with the number of dinners cooked (“5 dinners cooked. Anything left over?”) and any leftover dinners still open. “Yes, all right” answers it and changes nothing else. “Change or add leftovers” answers it and opens last week. It is asked once for each ended week, and only if a day is assumed cooked or a leftover day is open: a week in which every dinner was ticked or changed by hand has nothing left to ask, because each tick already asked “Any left over?”.
- **Leftovers from a past week.** In a past week, a cooked recipe day offers “Any left over?”, which opens the leftover sheet with that day as the cooked date. As in the leftovers feature, this works up to 7 days after that date, and the button goes once that day has a logged batch.
- **A past week on the board.** It has the same layout as any week and is read-only. Each day shows its planned card with the outcome beside it, and a cooked day may offer “Any left over?”. A replaced plan shows both: the planned recipe struck through and “Instead: omelette”.
- **Recipe history.** A recipe’s screen shows how often and when: “Cooked 6 times. Last: Tue 8 Dec.”, with the dates listed below.
- **Use a week again.** A past week can be copied onto any upcoming week from the weeks overview. Its recipes land as fixed days. Leftovers, skipped days and deleted recipes are left out.
- **Extra cooking.** A batch cooked outside the plan (leftovers feature) appears on its date as “Also cooked”.
- **Corrections.** Outcomes can be corrected for 4 weeks after a week ends. A day changed to Not cooked or Something else puts the planned recipe back at the front of its weekday’s queue for upcoming weeks. The current week is not rearranged.
- **Storage.** History is kept without a time limit, on the device like everything else, and can be cleared in settings.

**Acceptance (starting targets):** 70% of ended weeks are reviewed within 3 days, and “when did we last cook this?” is answered in two taps from the recipe grid.

## 8. Effects on other features

| Feature | Effect |
| --- | --- |
| Rotation | Editing the rotation updates forecast days at once. Fixed days, the current week and the past stay as they are. |
| Suggestions | “Time since cooked” and “Habit” read from history |
| Shopping list and Bring! | Lists for as many weeks as the user picks (the default is a setting, 2 weeks unless changed). Building one fixes its days. |
| Leftovers | Frozen leftovers and double batches can be planned on any upcoming day |
| Pantry | Unchanged. The pantry check runs when a list is built, never for forecast weeks. |

## 9. Design notes

These follow the UI/UX design document.

- **Pencil and ink.** A forecast day has a pencil outline and no shadow, but keeps its picture and title in full. A fixed day is an ordinary inked card. Neither looks like a suggestion, which is grey, ends in a question mark and carries the star.
- **Past weeks** sit flat: no shadow and no dice. The outcome is an inked tick, a hollow tick or a word, never a colour.
- **Today’s ring** appears only in the current week.
- **Motion.** Changing week slides the board sideways in 200 ms. With reduced motion it switches instantly.
- **Still to draw:** the week title with arrows, the forecast card, the past-day card with its outcome, the weeks overview row, the week review card and the Away range picker.

| Where | Write | Not |
| --- | --- | --- |
| Planning-day nudge | Next week is pencilled in. Have a look? | Weekly plan generated |
| Upcoming week, once above the board (screen readers hear it on each forecast card) | From your rotation. It may still move. | Tentative assignment |
| Week review | Is last week right? | Please confirm completion status |
| No history yet | Your first week will show up here when it ends. | No data |

## 10. Data model

| Object | Purpose | Key fields |
| --- | --- | --- |
| WeekPlan, added fields | One week of the board | stage (upcoming, current, past), reviewedOn, noRecord |
| WeekPlan day, added fields | The plan and the outcome of one day | origin (forecast, fixed), outcome (cooked, leftovers eaten, something else, not cooked, skipped, unconfirmed), cookedInstead (recipeId or typed name), titleAtTheTime |
| AwayRange | A span of skipped dates | from, to |
| RotationSlot, added field | One weekday’s ordered favourites | servedOutOfTurn (recipes that skip their next turn) |

- **Forecasts are computed, not stored.** Only the fixed days of upcoming weeks are saved.
- **A started week is saved whole.** History keeps each recipe’s title as it was, so later renames and deletions do not rewrite the past.

## 11. Edge cases

| Case | Behaviour |
| --- | --- |
| Rotation edited | Forecast days update. Fixed days stay. |
| A fixed day’s recipe is deleted from the library | An upcoming day becomes free. A past day keeps the title. |
| A weekday has no recipes | Its forecast is a free day |
| App not opened for several weeks | Those weeks are No record, and the rotation resumes where it stopped |
| Card dropped on a past day | Not accepted. Past plans are read-only. |
| Fresh leftover dragged to a day after its eat-by date | Not accepted, as in the leftovers feature |
| A day changes after its list was built | The list updates like any list, and the day stays fixed |
| Week start changed between Monday and Sunday | Past weeks keep their days. Upcoming weeks are cut anew, and fixed days keep their dates. |

## 12. Success metrics

These targets are proposals to validate, not benchmarks.

| Metric | Starting target |
| --- | --- |
| Weekly active users who open an upcoming week | 50% |
| Monthly active users who fix a day beyond next week | 20% |
| Ended weeks reviewed within 3 days | 70% |
| Monthly active users who open a past week or a recipe’s history | 40% |

## 13. Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| The app stops feeling light | Users feel they must plan weeks ahead | The default view is unchanged. Other weeks are one swipe away, and nothing has to be planned. |
| “Why did my future week change?” | Lost trust in the plan | Pencil for forecast and ink for fixed, one line of copy on forecast days, fixed days never move |
| Nobody ticks, so history is wrong | A record that says cooked when it was not | Planned recipes count as cooked, one question a week, every day can be corrected, leftovers are never assumed eaten, No record for unopened weeks |
| History lives on one phone | It is lost with the device | History is part of the backup file that the user saves in Settings (product spec §10). Sync arrives with household sharing. |
| Shopping several weeks ahead with a stale pantry | Missing or duplicate items | Pantry check when the list is built, default of two weeks (a setting, 1 to 4) |

## 14. Open questions

Each line states the default this spec assumes.

- [x] **Phase.** MVP or later? Decided: ship before the beta.
- [x] **Record from day one.** History cannot be filled in afterwards. Should the MVP already save past weeks, before there is a screen for them? Decided: yes.
- [x] **Horizon.** 8 weeks, or more? Decided: no limit, as far ahead as the user wants (frozen leftovers can then be planned on their last good day).
- [x] **Look of a forecast day.** A pencil outline, or an ordinary card with a Fixed tag on the days that are fixed? Decided: a solid pencil outline and no shadow. Never dashed: the design doc uses a dashed pencil outline for suggestions.
- [x] **Longer shopping.** Lists for more than two weeks? Decided: the user picks how many weeks; the default stays this week and next week. Since 24 December 2026 the default is a setting: 1, 2, 3 or 4 weeks, 2 unless changed.
- [x] **Unconfirmed days.** Count them as served, or ask every time? Decided, changed by the owner on 24 December 2026: assume a planned recipe was cooked, and ask once a week whether last week is right and whether there are leftovers. A planned leftover is not assumed eaten. The rotation moves on regardless. (Before: they held back suggestions and history.)
- [x] **Export.** Should history be exportable as text or a spreadsheet? Decided: not in the first version.
- [x] **Insights.** “Most cooked” and “not cooked for 8 weeks” lists? Decided: later; the suggestion factors already use the data.
- [x] **Day notes.** A short note on a day, such as “Guests, 6 people”? Decided: later, with per-day servings (project plan 4.1).

## 15. Changes to the product spec

These apply when the feature is scheduled. Until then the product spec only points here.

- **Section 4.** The first view of the Week tab shows any week, and the switch reads Week and Rotation.
- **Section 4.** Next week is always visible, and the planning day becomes a nudge.
- **Section 6.** “Shop” can cover as many weeks as the user picks (the default is a setting, 2 weeks unless changed).
- **Section 7.** “Time since cooked” and “Habit” read from history.
- **Section 10.** WeekPlan gains stage, origin and outcome, and RotationSlot gains servedOutOfTurn.
