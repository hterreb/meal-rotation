# Meal Rotation — feature spec: nutrition labels and a balanced week

Draft v0.2 · 21 December 2026 · extends the product spec (v0.9) · v0.2: the owner's answers to the expert-review questions (§15), pending the expert's review

Every recipe gets a three-step label, Light, Medium or Rich, worked out from its calories, fat, saturates, sugars and salt per serving. The week gets a score from the average, and the app uses both to suggest a more varied, better balanced week.

## 1. Problem and goals

**Problem.** The rotation knows what a household likes, not what the week adds up to. Three rich dinners in a row, no fish for a month or pasta four nights running go unnoticed, because nothing in the app shows the nutritional shape of a recipe or of a week.

| Goal | Target |
| --- | --- |
| See a recipe’s nutrition at a glance | A label on every recipe card and every day card |
| See how the week adds up | One score, the average of the planned dinners |
| Get a better balanced week without planning it | Suggestions and the rotation order take balance into account |
| Stay honest about the numbers | Estimates are shown as estimates, with their source |

**Scope change.** The product spec lists nutrition and calorie tracking as out of scope for v1. This feature is proposed for a later release, and it still tracks nothing a person eats: it labels recipes and plans.

**Not in scope:** what anyone actually ate, personal calorie or weight goals, diets for medical conditions, vitamins and minerals, lunch, breakfast, snacks and drinks, and recipes from outside the library.

**Depends on:** smart tags and ingredient matching (product spec, section 7), suggestions (section 7), the weekly rotation (section 4) and the weeks-ahead feature for the forecast.

## 2. How it works

1. **Estimate.** At import, the app works out the nutrition of one serving from the ingredient list, or takes the values the recipe states.
2. **Rate.** Five measures get a level each: energy, fat, saturates, sugars and salt. Fibre and vegetables earn plus points.
3. **Label.** The recipe gets a score from 0 to 10 and a label: Light, Medium or Rich.
4. **Show.** The label sits on recipe cards and on the day cards of the week.
5. **Add up.** The week shows the average score of its planned dinners and six balance checks.
6. **Balance.** Suggestions and the rotation order favour whatever the week is missing.

## 3. Terms

| Term | Meaning |
| --- | --- |
| Measure | One of the five rated values: energy, fat, saturates, sugars, salt |
| Level | Low, medium or high for one measure, shown green, amber or red |
| Plus point | A point earned for fibre or for vegetables |
| Score | A recipe’s rating from 0 to 10 |
| Label | Light, Medium or Rich, derived from the score |
| Week score | The average score of the planned dinners |
| Balance check | A yes-or-no test on the week, such as “at least one fish dinner” |

## 4. Where the numbers come from

Nutrition per serving is an estimate calculated from the ingredient list, and the app says so wherever it shows a number.

**Order of sources**

1. Values the user has typed in.
2. Values stated on the recipe’s own page, where it carries nutrition data.
3. A calculation from the ingredients.

**The calculation**

- **Composition tables.** Each matched ingredient links to an entry in a national food composition table with values per 100 g.
- **Grams.** Amounts such as “1 onion” or “2 tbsp oil” are converted to grams. The totals are divided by the number of servings.
- **AI at import only.** The model links ingredients to table entries and converts units in the same call that imports the recipe. Viewing a label costs nothing.
- **Cooked weight.** Levels per 100 g need the weight of the finished dish. Dry pasta, rice and pulses are converted to their cooked weight, and added water and stock count.
- **Assumed amounts.** “Oil for frying” without an amount counts as one tablespoon. “Salt to taste”, or salt without an amount, counts as 0.5 g per serving, and the notes under the table say so. Pepper to taste is not counted. A line with an amount counts, also when it says “to taste”, “optional” or “plus extra for serving”; only a line without an amount is left out for these words.
- **Not included.** Sides the recipe only mentions, such as “serve with rice”, and drinks.

| Table | Market | Licence, as documented by projects that bundle it |
| --- | --- | --- |
| CoFID 2021 (McCance and Widdowson) | United Kingdom | Open Government Licence v3.0, attribution required |
| Bundeslebensmittelschlüssel (BLS) 4.0 | Germany | CC BY 4.0, attribution required |
| USDA FoodData Central | Fallback for gaps | Public domain (CC0 1.0) |

**Showing the result**

- **Coverage.** If less than 70% of the ingredient weight could be matched, the recipe gets no label and reads “Not enough data”.
- **Rounded.** Energy is rounded to 10 kcal, grams to whole numbers and salt to 0.1 g, each with the word “about”.
- **Source line.** The recipe screen says which of the three sources the values come from.
- **Editable.** The user can correct any value. A corrected recipe is marked “Your values”.

**Acceptance (starting targets):** 85% of imported recipes get a label. On a test set of 50 recipes with reference values, the median energy error per serving is at most 15%, and our label is the label of the page's own fat, saturates, sugars and salt (rated with our serving weight and vegetables) for 80% of the pages that state all four (a recipe without a label counts as different). The reference is the recipe page's own value, which its publisher also estimated, so the set used to tune the calculation never counts: the targets are measured on a fresh set. A page value that looks impossible for its own ingredients is marked doubtful when the set is collected, before any measurement, and does not count; it is never removed after a result. Decided 29 December 2026, after four fresh sets reached 66% to 74% within 25% of energy: the label is what people see. It replaces “energy within 25% for 80%” (27 December 2026), which replaced “within 15% for 80%”. Release decision (owner, 29 December 2026, after a fresh set got the same label for 72%): the feature is released with the accuracy reached. Tuning goes on after release; each round is measured once on a new fresh set (project plan item 4.10).

## 5. Rating a recipe

The four nutrient levels follow the UK’s published front-of-pack criteria per 100 g. The UK per-portion red limits (21 g fat, 6 g saturates, 27 g sugars, 1.8 g salt) are not used: on a dinner of 400 to 700 g they made nearly every dish red, and the energy level already catches large portions. The energy level, the plus points and the way everything combines into one score are this spec’s own proposal.

| Measure | Low (green) | Medium (amber) | High (red) | Basis |
| --- | --- | --- | --- | --- |
| Energy | Up to 600 kcal per serving | 601 to 800 kcal | Over 800 kcal | UK rule of thumb of about 600 kcal for dinner, 30% of 2,000 kcal. The 800 kcal line is ours. |
| Fat | 3.0 g or less per 100 g | Over 3.0 g to 17.5 g per 100 g | Over 17.5 g per 100 g | UK front-of-pack criteria |
| Saturates | 1.5 g or less per 100 g | Over 1.5 g to 5.0 g per 100 g | Over 5.0 g per 100 g | UK front-of-pack criteria |
| Sugars | 5.0 g or less per 100 g | Over 5.0 g to 22.5 g per 100 g | Over 22.5 g per 100 g | UK front-of-pack criteria |
| Salt | 0.3 g or less per 100 g | Over 0.3 g to 1.5 g per 100 g | Over 1.5 g per 100 g | UK front-of-pack criteria |

| Plus point | Earned when one serving has | Basis |
| --- | --- | --- |
| Fibre | 9 g of fibre or more | 30% of the 30 g a day in the DGE’s reference values. The 30% share is ours. |
| Vegetables | 160 g or more of vegetables, fruit or pulses. Juice and smoothies count for at most 80 g. | Two 80 g portions of the UK’s 5 A Day, which counts juice as one portion at most. Two at dinner is ours. |

**From levels to a label**

- **Score.** Start at 10. Take off 1 for every amber level and 2 for every red level. Add 1 for every plus point. The result stays between 0 and 10.
- **Light.** A score of 8 or more with no red level.
- **Rich.** A score of 4 or less.
- **Medium.** Everything else.

Example, with illustrative numbers rather than measured values:

| Dinner | Amber levels | Red levels | Plus points | Score | Label |
| --- | --- | --- | --- | --- | --- |
| Chickpea dal with rice | None | None | 2 | 10 | Light |
| Fish tacos | Fat, salt | None | 0 | 8 | Light |
| Lemon chicken traybake | Fat | None | 0 | 9 | Light |
| Mushroom risotto | Fat, saturates, salt | None | 0 | 7 | Medium |
| Spinach lasagne | Energy, fat, saturates, salt | None | 0 | 6 | Medium |
| Homemade pizza | Fat, salt | Energy, saturates | 0 | 4 | Rich |

**Limits of this rating**

- **Made for packs, used for plates.** The UK criteria were written for packaged food and give no overall grade. Using them for home-cooked dinners and adding them up is an adaptation.
- **Expert review.** A registered dietitian or nutritionist reviewed the thresholds, the plus points and the scoring (done 21 December 2026).
- **Adults only.** The reference values are those for an average adult.

## 6. The label

- **Three words.** Light, Medium and Rich are food words, not verdicts. The app never calls a recipe good, bad, healthy or unhealthy.
- **Three positions.** The label is a small capsule with three dots in a row, like a traffic light on its side. One dot is lit: left for Light, middle for Medium, right for Rich.
- **Never colour alone.** Position carries the meaning, colour repeats it, and the word appears wherever there is room.
- **Where it shows.** On recipe cards in the grid and the tray, on day cards in the week, and on the recipe screen with the full table.
- **Recipe screen.** Five rows, one per measure: the amount per serving, its share of the adult reference intake (2,000 kcal, 70 g fat, 20 g saturates, 90 g sugars, 6 g salt) and the level in words. Plus points and the source line follow.
- **Calories.** The recipe screen shows “about 480 kcal per serving”. Cards show calories only if the user switches that on.
- **No label.** A recipe without enough data shows “Not enough data” on its screen and nothing on its card. The screen lists the lines that are not counted and says how to fix them: link the line to a food, or give it an amount in grams.
- **Match again.** A recipe with an unlinked ingredient line offers “Match ingredients again” under its ingredient list, also when nutrition labels are off. It tries the device matcher, then the same AI link call as at import, for those lines only. A line the user marked “not a grocery item” is left alone. The result says how many lines were matched, or why matching is not available (offline, daily limit). The label follows at once.
- **Screen readers.** The label is read as words: “Light. About 480 kilocalories per serving.”

## 7. The week

The week is judged on its planned dinners only, and the app says so once on the week screen: “Based on your planned dinners.”

**Week score**

- **Average.** The week score is the average of the scores of all planned dinners, to one decimal. Leftover dinners count with their recipe’s score. Skipped and free days are left out.
- **Label.** 8.0 or more is a Light week, 5.0 to 7.9 a Medium week, below 5.0 a Rich week.
- **Where.** In the title row of the week, as the score, the capsule and the split: “7.3, 3 light, 2 medium, 1 rich”.
- **Minimum.** A week needs three labelled dinners to get a score. Below that it reads “Not enough dinners to score”.
- **Example.** The six dinners in section 5 average 7.3, a Medium week.

**Balance checks**

A week can score well and still be lopsided, so six checks look at what the dinners are made of. The UK’s Eatwell Guide takes the same view: the balance does not have to be right in every meal, but over a day or a week.

| Check | Met when | Basis |
| --- | --- | --- |
| Vegetables | The planned dinners average at least two portions (160 g) of vegetables, fruit or pulses per serving | UK 5 A Day with 80 g portions. Two at dinner is ours. |
| Fish | At least one fish dinner | UK: two portions of fish a week, one of them oily. DGE: fish once or twice a week. |
| Pulses | At least one dinner built on beans, lentils, chickpeas, tofu or hummus | DGE: pulses at least once a week |
| Meat | Meat and sausage in the planned dinners add up to no more than 300 g per person | DGE: no more than 300 g of meat and sausage a week |
| Wholegrain | At least two dinners use a wholegrain staple, such as brown rice or wholewheat pasta | Both guides advise choosing wholegrain. The number is ours. |
| Variety | At least four different main ingredients, and none more than twice | Ours |

- **Shown as a count.** The title row adds “4 of 6 checks”. A tap opens the list with a tick or an open circle for each.
- **Per check off switch.** Each check can be switched off, for example fish and meat in a vegetarian home.
- **Past weeks.** A past week keeps its score and checks. There are no streaks, trends or targets.

## 8. Influence on suggestions and the rotation

Balance becomes a new suggestion factor and can reorder the rotation. Everything stays a proposal: nothing changes without a tap or a drop.

- **Balance factor.** For a free day, recipes that raise the week score or meet an open check rank higher. The reason names the gain: “Adds fish to the week” or “Lighter than the rest of the week”.
- **One swap at a time.** In a Rich week, or when a check is open and no day is free, one pencil line proposes a swap: “Swap Friday’s pizza for fish tacos? Week 7.3 to 8.0.” A second proposal appears only after the first is answered.
- **Fill my week.** It fills free days for the best week score and the most checks met.
- **Balanced order.** A separate setting, off by default. When the user switches nutrition on, the app asks once whether to balance the order too. With this setting on, the forecast may take a weekday’s favourites out of their listed order. It picks, for each weekday, any favourite that has not yet had its turn in the current round, so that the seven days together give the best week. Every favourite still comes up once per round.
- **Example of balanced order.** Monday’s list is lasagne, shepherd’s pie, veg curry. If next week already holds pizza and risotto, veg curry moves ahead for that Monday, and the other two follow in the weeks after.
- **Explained on the card.** A day moved by balanced order says so in its detail: “Moved ahead to balance the week.”
- **Gaps in the rotation.** The Rotation view shows the split of each weekday’s list and names what the favourites cannot provide, for example “No fish dish among your favourites”.

**What balance never overrides**

- **Fixed days and the current week** stay as they are.
- **Use it up.** A leftover that needs eating still outranks everything.
- **Effort fit.** A recipe that is too slow for a busy day is not suggested for it, however well it would balance the week.
- **Dismissals.** A dismissed proposal lowers that pairing, as for any suggestion.

**Acceptance (starting targets):** in households that keep balanced order on, the median week score is at least 0.5 higher than in their last four weeks before it, and 40% of swap proposals are accepted.

## 9. Responsible use

Calories and food ratings are not welcome or helpful for everyone, so the feature is built to be quiet and easy to leave.

- **Opt-in.** Labels and the week score are off until the user switches them on. Balanced order is a second choice, offered once at that moment and off until the user says yes.
- **Hide calories.** Calorie numbers can be hidden everywhere while the labels stay.
- **No personal targets.** The app has no calorie budget, weight, body data or goals, and never compares the user with anyone.
- **No pressure.** No notifications, streaks, badges or warnings about nutrition. A Rich week is shown the same way as a Light one.
- **Plain words.** Nothing is called good, bad, a treat, a sin or a cheat. Suggestions say what a swap adds, never what the user did wrong.
- **Stated once.** When the feature is switched on, the app says: “General guidance for healthy adults, based on your planned dinners. It does not replace advice from a doctor or dietitian.”
- **Not for special needs.** Children’s needs, pregnancy, medical diets and recovery from an eating disorder are outside what this label can judge. The same note says so and points to professional advice.

## 10. Design notes

These follow the UI/UX design document, with one deliberate exception.

- **A second colour system.** The design document reserves strong colour for the seven weekday magnets. The label adds three signal colours, used nowhere else.
- **Kept apart from magnets.** The label is a capsule, never a circle, and it never sits where a magnet sits. Position, not colour, carries the meaning.
- **Dark-mode test (done 21 December 2026).** The first dark amber and red looked like small Tuesday and Monday magnets (CIEDE2000 8.8 and 8.2). They are now deeper and duller, at least 14 from every magnet. The unlit dots have a Pencil outline, so the lit position shows without colour (WCAG 1.4.11). A check on a real phone is still to do.
- **Still to draw:** the capsule in its three states, the week title row with score and checks, the measures table on the recipe screen, the checks list and the swap line.

| Signal colour | Light mode | Contrast on Paper | Dark mode | Contrast on Paper |
| --- | --- | --- | --- | --- |
| Green | #12806A | 4.9 : 1 | #4FD1B5 | 7.9 : 1 |
| Amber | #A86400 | 4.7 : 1 | #A88B36 | 4.6 : 1 |
| Red | #C0362C | 5.5 : 1 | #D17376 | 4.6 : 1 |

| Where | Write | Not |
| --- | --- | --- |
| Label | Light, Medium, Rich | Healthy, unhealthy, good, bad |
| Calories | About 480 kcal per serving | 483 kcal |
| Swap proposal | Swap Friday’s pizza for fish tacos? Week 7.3 to 8.0. | Your week is unhealthy |
| Reason on a suggestion | Adds fish to the week | You have not eaten fish |
| Estimate | Estimated from the ingredients | Nutrition facts |

## 11. Data model

| Object | Purpose | Key fields |
| --- | --- | --- |
| NutritionFacts | The values of one serving of a recipe | recipeId, energyKcal, fat, saturates, carbohydrate, sugars, fibre, protein, salt, servingWeight, vegetableGrams, meatGrams, origin (calculated, recipe, user), coverage, assumptions |
| Item, added fields | Link from an ingredient to the composition table | compositionRef, gramsPerUnit, foodGroup (vegetable, fruit, pulse, fish, oily fish, meat, processed meat, wholegrain, other) |
| NutritionSettings | The household’s choices | enabled, showCaloriesOnCards, hideCalories, balancedOrder, checksOff, table (CoFID, BLS, USDA) |

- **Ratings are computed.** Levels, plus points, score and label are worked out from NutritionFacts whenever they are needed, so a change to the rules re-rates every recipe at once.
- **Week values are computed** from the plan in the same way.

## 12. Edge cases

| Case | Behaviour |
| --- | --- |
| Ingredient without an amount | The assumed amount is used and listed under the table |
| Ingredient line not linked to a food | Listed as not counted. “Match ingredients again” retries the link; the line’s link button sets it by hand |
| Servings missing | The recipe gets no label until the user sets them |
| Servings changed | Per-serving values and the label are recalculated |
| Stated and calculated values differ by more than 25% | The stated values are shown, with a note that the calculation differs |
| Calculated energy above 1,500 kcal per serving | A note asks to check the number of servings: some pages give the amounts for more servings than they state |
| Ingredient edited | The recipe is recalculated on the device from stored table values |
| Fewer than three labelled dinners | No week score. The checks still show. |
| Leftover planned on a day | Counts once, with its recipe’s score |
| A whole weekday list is Rich | Balanced order cannot help. The Rotation view names the gap. |
| Feature switched off | Labels, score, checks and balanced order disappear. The stored values are kept. |

## 13. Success metrics

These targets are proposals to validate, not benchmarks.

| Metric | Starting target |
| --- | --- |
| Imported recipes that get a label | 85% |
| Households that switch the feature on | 30% |
| Households that switch it off again within a month | Under 15% |
| Swap proposals accepted | 40% |
| Weeks with at least 4 of 6 checks met, among households using balanced order | 60% |

## 14. Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Estimates are taken as exact | Misplaced trust | “About”, rounding, source line, coverage threshold, editable values |
| The rating is not sound | Misleading labels | Published criteria where they exist, the rest marked as ours, expert review before release |
| Labels feed worry about food | Harm to some users | Opt-in, hide calories, no targets or pressure, plain words |
| Dinners stand in for the whole diet | Wrong conclusions | “Based on your planned dinners” on the week, no daily totals |
| Wording counts as a health claim | Legal exposure | Legal review of all label and suggestion copy in each market |
| “Why did my week change?” | Lost trust in the rotation | Balanced order is a setting, moved days say why, fixed days never move |
| The app stops feeling light | Clutter | One small capsule per card, everything else behind a tap |

## 15. Open questions

Each line states the default this spec assumes.

The owner answered the expert-review questions on 21 December 2026. These answers are in the app now. The expert review (§5) was done the same day.

- [x] **Which scheme.** UK front-of-pack criteria everywhere. Nutri-Score is a registered trademark with its own conditions of use and is aimed at food brands.
- [x] **Per-serving red limits.** Not used. Levels are per 100 g only (§5).
- [x] **Energy lines.** 600 and 800 kcal.
- [x] **Score formula.** As written in §5.
- [x] **Plus points.** Fibre 9 g, vegetables 160 g. Fruit counts; juice and smoothies count for at most 80 g a serving.
- [x] **Week score.** The mean of the planned dinners, with the lines in §7. A leftover dinner counts with its recipe’s score.
- [x] **Check thresholds.** Fish 50 g, pulses 80 g cooked, wholegrain 50 g cooked in two dinners, variety four main ingredients.
- [x] **Meat limit.** 300 g a week, poultry included.
- [x] **Food groups.** Tofu and hummus count as pulses. Anchovies do not count as oily fish. Plain bread is not wholegrain.
- [x] **Coverage.** 70% of the ingredient weight (§4). The 25% line for stated values stays.
- [x] **Salt to taste.** Counts as 0.5 g per serving (§4).
- [x] **Household profiles.** One adult reference. A family reference that the user can set is a later feature (project plan 4.7).
- [x] **Balanced order by default.** A separate choice, off by default, offered once when nutrition is switched on (§8, §9).
- [ ] **Vitamins and minerals.** “Complete” here means balance across food groups. Should micronutrients ever be rated? Default: no.
- [ ] **Licences.** The licences in section 4 come from projects that bundle the tables. Default: read each licence text before shipping.
- [ ] **Phase.** Default: after the MVP, once smart tags and ingredient matching have proved accurate.

## 16. Changes to other documents

These apply when the feature is scheduled.

- **Product spec, section 1.** Nutrition labels move from “not in scope” to a later release. Tracking what people eat stays out.
- **Product spec, section 7.** Balance joins the suggestion factors. “The weekly proposal still follows the rotation order” gains the exception of balanced order.
- **Weeks-ahead feature, section 5.** “Each weekday continues its list in order” gains the same exception.
- **Design document, colour.** Three signal colours are added for the label only.
- **Pantry symbols.** No change.

## Sources

Checked 20 December 2026.

- [UK government guide to creating a front-of-pack nutrition label](https://www.rbkc.gov.uk/sites/default/files/media/documents/Guide%20to%20creating%20a%20front%20of%20pack%20%28FoP%29%20nutrition%20label%20for%20pre-packed%20products%20sold%20through%20retail%20outlets.pdf): criteria for fat, saturates, sugars and salt per 100 g and per portion.
- [GOV.UK, calorie guidelines remain unchanged](https://www.gov.uk/government/news/behind-the-headlines-calorie-guidelines-remain-unchanged): 400-600-600 rule of thumb, 30% of daily energy at dinner.
- [NHS, the Eatwell Guide](https://www.nhs.uk/Livewell/goodfood/Pages/the-eatwell-guide.aspx) and [the accessible version](https://www.food.gov.uk/sites/default/files/media/document/the-eatwell-guide-accessible-version.pdf): 5 A Day, 80 g portions, fish twice a week, red and processed meat, balance over a day or a week.
- [DGE, Gut essen und trinken, information sheet](https://www.uniklinik-freiburg.de/fileadmin/mediapool/10_andere/gastronomie/DGE/Infoblatt-DGE-Empfehlungen.pdf): pulses at least once a week, fish once or twice, no more than 300 g of meat and sausage.
- [DGE, preamble to the meal plans](https://www.dge.de/fileadmin/dok/gesunde-ernaehrung/ernaehrungsempfehlung/Final-Praeambel-Speiseplaene.pdf): 30 g of fibre a day.
- [Santé publique France, Nutri-Score](https://www.santepubliquefrance.fr/en/nutrition-and-physical-activity/nutri-score): trademark, registration and conditions of use.
- [MyFoodData, about the data](https://www.myfooddata.com/about-the-data) and [a licence overview from an open-source app](https://github.com/gunee-exe/Calori/blob/master/DATA-LICENSES.md): licences of CoFID, BLS and USDA FoodData Central.
