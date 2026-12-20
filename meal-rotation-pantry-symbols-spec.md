# Meal Rotation — pantry item symbols: catalogue and drawing spec

Draft v0.2 · 19 December 2026 · extends the product spec (v0.8) and the UI/UX design document

This spec lists 514 symbols for pantry and shopping-list items, each with its English and German names and a drawing brief, plus the rules a drawing agent needs to turn them into one consistent line-art set.

v0.2 records the pilot review of 19 December 2026: the letter fallback (§2), the pot form (§4), the butter brief (§7.5), the order of work (§9) and the answers to the open questions (§10). The preview image predates v0.2 and still shows the pot with its tab.

## 1. Why a new set

Today the app has only broad symbols, so many different items share one. The fix is one symbol per item. A check of existing sources found no set that can simply be taken over: the complete catalogues are not free to reuse, and the free icon sets are far too small.

| Source | What it is | Size | Usable for us |
| --- | --- | --- | --- |
| Bring! catalogue | The item list behind Bring!’s own symbols, one file per locale, including de-DE, de-AT, de-CH, en-GB and en-US | About 375 articles (reported for de-CH) | No open licence found. It is the benchmark for breadth and quality. Neither its list nor its drawings may be copied. |
| KitchenOwl | Open-source grocery list app with default items in many languages, German included | About 490 strings | Code and item list are under AGPL-3.0, so the list can serve as a cross-check but should not be copied into a closed app. Its symbols come from Icons8 and may not be reused. |
| Lucide | Open line-icon set | 88 food and drink icons | ISC licence, free to use. Far too few, and a mix of ingredients, dishes and tableware. |
| Tabler Icons | Open line-icon set | Over 6,000 icons, food being one category among many | MIT licence, free to use. Same gap. |
| OpenMoji | Open emoji set with line versions | The emoji standard has about 130 food and drink emoji | CC BY-SA 4.0, so attribution and share-alike apply. Produce is covered, packaged groceries hardly at all. |
| ONS basket, United Kingdom | Official list of representative goods used to measure inflation | 760 items in 2026, a quarter of them food and non-alcoholic drinks | A check list for what British households buy. Not a symbol source. |
| Destatis basket, Germany | Official list of goods types used to measure inflation | About 700 goods types | A check list for what German households buy. Not a symbol source. |
| Instacart dataset | Product names from real orders in the United States | About 49,700 products in 134 aisles | Too fine-grained: brands and pack sizes, not items. |

So the set is drawn from scratch. The catalogue in section 7 was compiled for this spec to cover both markets. With 499 food and drink symbols it is somewhat larger than the Bring! and KitchenOwl lists, because it has one symbol per catalogue item. It was checked against the two official baskets on 19 December 2026 (see section 8 for how); a line-by-line check of the downloadable ONS and Destatis item lists is still open in section 10.

## 2. How the app uses a symbol

- **One item, one symbol.** Every canonical item (product spec, section 7) carries a `symbolId` from this catalogue.
- **Sharing only inside a row.** Names listed in one row share that symbol: clementines and satsumas both show the mandarin. Items from different rows never share a symbol.
- **Names in brackets are search terms.** They cover the United States, Austria and Switzerland and common synonyms, so “zucchini”, “Zucchetti” and “courgette” all resolve to `veg-courgette`.
- **Variants fall back to the base item.** Organic milk, a brand name or frozen broccoli show the base symbol when the catalogue has no row of their own.
- **No match, no guess.** An item without a symbol shows its first letter, large and in the text colour, in the symbol’s box and with no circle behind it, so it sits in line with the drawn symbols. It never borrows a neighbour’s symbol.
- **Size.** 32 pt in pantry, scan and pantry-check rows. 24 pt wherever space is tight.
- **Always beside the name.** A symbol is decoration next to the item’s name and is hidden from screen readers. It is never the only label.
- **Colour.** Symbols take the text colour: Ink for what is decided, Pencil for uncertain scan finds.

## 3. Drawing rules

Bring! is the quality bar: one clear object per symbol, an even line and a shape that still reads at small size. Every drawing is original. Nothing is traced or adapted from Bring!, Icons8 or any other set.

**Canvas**

- **Grid.** 32 × 32 units. One unit is one point at the 32 pt display size.
- **Live area.** The outer edge of every stroke stays between 2 and 30, so path coordinates stay between 2.9 and 29.1.
- **Line.** One stroke width of 1.75, round caps and round joins, the same as the interface icons in the design document.
- **No fills.** The only solid shapes are dots of radius 0.9 for seeds, pores and crumbs.
- **One colour.** `currentColor`, so the app can tint a symbol and dark mode works without a second file.

**Content**

- **Silhouette first.** The outline alone should identify the item. Add at most three interior details.
- **One to three objects.** A plural name does not mean a crowd: “potatoes” is one potato.
- **Flat view.** Front or side view. A cut face is shown only where the brief says so.
- **Size.** The subject measures 22 to 26 units along its longer side and is centred by eye.
- **Breathing room.** Parallel strokes keep a gap of at least 1.5. No closed shape is smaller than 3 units across.
- **Texture.** Only dots, short dashes, rings and simple grids. No shading and no hatching.
- **No writing.** No letters, numerals or words, so one drawing serves every language.
- **No brands.** No logos and no bottle, jar or pack shape that belongs to one brand.
- **No cartoon faces.** Food gets no eyes or mouth. A whole fish keeps its eye.

**File format**

Every file is named `<id>.svg` and starts with exactly this root element:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
```

- **Allowed elements.** `path`, `circle`, `ellipse`, `rect`, `line`, `polyline` and `polygon`.
- **Not allowed.** `text`, `g`, `transform`, `style`, `class`, `id`, masks, clip paths, gradients, filters and images.
- **Dots.** Written as `<circle r="0.9" fill="currentColor" stroke="none"/>` with their own centre.
- **Budget.** At most 14 elements and 1,200 bytes per file, with coordinates rounded to two decimals.

## 4. Forms

Packaged goods are drawn as one of 18 shared container shapes plus a small glyph that says what is inside. Reusing the same shape keeps the set coherent, and it makes “tinned tomatoes”, “passata” and “tomato purée” different at a glance.

| Form | Used for | Glyph area | Geometry |
| --- | --- | --- | --- |
| `tin` | Tinned food | 12 × 8 at 16, 21 | `<path d="M7.5 9v15c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3V9"/><ellipse cx="16" cy="9" rx="8.5" ry="3"/><path d="M7.5 12.5c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3"/>` |
| `tin-flat` | Flat fish tins | 12 × 6 at 14, 18.5 | `<rect x="4" y="10" width="24" height="13" rx="6.5"/><path d="M8 16.5c0-2 1.6-3.5 3.5-3.5h9c1.9 0 3.5 1.5 3.5 3.5"/><circle cx="23" cy="18.5" r="1.6"/>` |
| `jar` | Jam, pickles, sauces, spreads | 12 × 12 at 16, 19 | `<rect x="9.5" y="4" width="13" height="4" rx="1.2"/><path d="M11 8c-2 1.2-3 2.6-3 5v12a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V13c0-2.4-1-3.8-3-5"/>` |
| `jar-spice` | Ground spices and dried herbs | 6 × 12 at 16, 19 | `<rect x="10.5" y="4" width="11" height="5" rx="1.2"/><path d="M11.5 9v16.5a2.5 2.5 0 0 0 2.5 2.5h4a2.5 2.5 0 0 0 2.5-2.5V9"/>` |
| `bottle` | Oil, vinegar, sauces, wine | 7 × 9 at 16, 21.5 | `<rect x="13.5" y="3" width="5" height="3" rx="0.8"/><path d="M14.2 6v3.6c0 2-3.7 3-3.7 6.9V26a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-9.5c0-3.9-3.7-4.9-3.7-6.9V6"/>` |
| `bottle-squeeze` | Ketchup, hot sauce, washing-up liquid | 9 × 12 at 16, 18 | `<path d="M14.5 3h3l1 4h-5z"/><path d="M12 7h8a2.5 2.5 0 0 1 2.5 2.5V25a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3V9.5A2.5 2.5 0 0 1 12 7z"/>` |
| `bottle-pet` | Water and soft drinks | 8 × 7 at 16, 19.2 | `<rect x="13.5" y="3" width="5" height="2.6" rx="0.8"/><path d="M14 5.6v2c0 1.5-3.5 2-3.5 5.4v13a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V13c0-3.4-3.5-3.9-3.5-5.4v-2"/><path d="M10.5 14.5h11M10.5 24h11"/>` |
| `can` | Drink cans | 9 × 12 at 16, 16 | `<path d="M10 7.5l1.5-3h9l1.5 3v17l-1.5 3h-9l-1.5-3z"/><path d="M10 7.5h12M10 24.5h12"/>` |
| `carton-gable` | Milk | 9 × 11 at 16, 20 | `<path d="M10 11.5l3-5.5h6l3 5.5V26a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2z"/><path d="M10 11.5h12M13 6V4h6v2"/>` |
| `carton-brick` | Juice, plant drinks, passata | 10 × 13 at 16, 18.5 | `<path d="M9.5 8.5l2-3h9l2 3V26a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2z"/><path d="M9.5 8.5h13"/><rect x="17" y="3.4" width="3.6" height="2.6" rx="0.7"/>` |
| `bag-paper` | Flour, sugar, oats | 11 × 12 at 16, 19.5 | `<path d="M8.5 10l2-5.5h11l2 5.5v16a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z"/><path d="M8.5 10h15M12.5 4.5L14 10"/>` |
| `bag-pillow` | Rice, pulses, nuts, coffee, crisps, frozen food | 11 × 12 at 16, 16 | `<path d="M9 5h14v22H9z"/><path d="M9 8h14M9 24h14"/>` |
| `box` | Cereal, tea, baking aids | 11 × 14 at 16, 19 | `<rect x="8.5" y="4" width="15" height="24" rx="1.5"/><path d="M8.5 9h15"/>` |
| `box-flat` | Frozen pizza, foil, cling film | 18 × 7 at 16, 18 | `<rect x="4" y="9" width="24" height="14" rx="1.5"/><path d="M4 12.5h24"/>` |
| `tub` | Spreads, soft cheese, quark, stock powder | 9 × 9 at 16, 19 | `<path d="M9.5 11h13l-1.3 14.3a2 2 0 0 1-2 1.7h-6.4a2 2 0 0 1-2-1.7z"/><path d="M8 11h16M8 11V9.5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1V11"/>` |
| `pot` | Yoghurt, cream | 7 × 11 at 16, 18 | `<path d="M10.5 9h11L20 25.5a2 2 0 0 1-2 1.8h-4a2 2 0 0 1-2-1.8z"/><path d="M9.5 9h13"/>` |
| `tube` | Tomato purée, mustard | 6 × 9 at 16, 16 | `<rect x="13.5" y="3" width="5" height="3.5" rx="0.8"/><path d="M13 6.5h6l2.5 16h-11z"/><path d="M10.5 22.5h11v5h-11z"/>` |
| `sachet` | Yeast, baking powder, seasoning mixes | 10 × 13 at 16, 18 | `<path d="M9.5 7l1.6 1.6L12.7 7l1.6 1.6L16 7l1.7 1.6L19.3 7l1.6 1.6L22.5 7v20h-13z"/>` |

- **Exact reuse.** A brief that names a form uses the geometry from this table unchanged.
- **Size words.** “Small”, “slim”, “tall”, “squat”, “wide” and “half height” allow the form’s width or height to change by up to 30%. Corner radii and stroke stay the same.
- **Glyph area.** The table gives the largest width and height a glyph may take and the point it is centred on.
- **Glyph.** One simple object, drawn with at most six strokes or dots. Open strokes read better than small closed shapes, and a glyph that clogs at 24 pt is simplified further.
- **Same glyph, same drawing.** A tomato glyph is the same tomato on the tin, the carton, the tube and the squeeze bottle.
- **Changes to a form.** Where a brief adds something to a form, such as a lifted lid or a dollop above the rim, only that part differs.

## 5. Marks

A mark shows a state that applies to many items. Marks are used only where a brief names one.

| Mark | Meaning | Drawing | Geometry |
| --- | --- | --- | --- |
| frozen | Sold frozen | Six-armed snowflake in the top-right corner | `<path d="M26 3.5v6M23.4 5l5.2 3M28.6 5l-5.2 3"/>` |
| plant-based | Plant-based substitute | One small leaf in the top-right corner | `<path d="M23 9.5c0-3.6 2.4-6 6-6 0 3.6-2.4 6-6 6z"/><path d="M23 9.5l3.2-3.2"/>` |
| smoked | Smoked | Three short wavy lines above the item, which then stays below y = 8 | `<path d="M12 6.5c-1.2-1.2 1.2-2.3 0-3.5M16 6.5c-1.2-1.2 1.2-2.3 0-3.5M20 6.5c-1.2-1.2 1.2-2.3 0-3.5"/>` |
| wholegrain | Wholegrain | Five dots scattered on the item itself | Five of `<circle cx="12" cy="14" r="0.9" fill="currentColor" stroke="none"/>` at positions that suit the item |

- **Corner marks need room.** With the frozen or plant-based mark, the main drawing moves 2 units to the left, so every x-coordinate of a form drops by 2 and the glyph centre moves with it. At least 1.5 units stay clear around the mark.
- **Wide forms move down.** `box-flat` and `tin-flat` are too wide to move sideways. They move 4 units down instead.
- **One mark per symbol.**

## 6. Reference symbols

These six symbols were drawn with the rules above and rendered to check them at 24, 32 and 64 pt in light and dark mode. They set the style: line weight, how much detail a glyph carries and how a mark sits. The preview image delivered with this spec shows them next to all 18 forms.

`fruit-apple`

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M16 9.5c-1.8-1.3-4-1.6-6-.5-2.8 1.6-3.6 5.3-2.6 9 1 3.8 3.4 7.5 6.1 8.3 1 .3 1.7-.3 2.5-.3s1.5.6 2.5.3c2.7-.8 5.1-4.5 6.1-8.3 1-3.7.2-7.4-2.6-9-2-1.1-4.2-.8-6 .5z"/><path d="M16 9.5c0-2 .6-3.8 2-5.5"/><path d="M18.3 6.2c1.7-1.5 3.7-1.8 5.7-1.2-1 2-2.8 3-5.2 2.8"/></svg>
```

`dairy-milk`

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M10 11.5l3-5.5h6l3 5.5V26a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2z"/><path d="M10 11.5h12M13 6V4h6v2"/><path d="M16 16.5c1.7 2.1 2.6 3.5 2.6 4.8a2.6 2.6 0 0 1-5.2 0c0-1.3.9-2.7 2.6-4.8z"/></svg>
```

`tin-chopped-tomatoes`

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 9v15c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3V9"/><ellipse cx="16" cy="9" rx="8.5" ry="3"/><path d="M7.5 12.5c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3"/><circle cx="16" cy="21.5" r="3"/><path d="M16 18.5v-1.3M14.5 17.7l1.5.8 1.5-.8"/></svg>
```

`bake-flour`

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 10l2-5.5h11l2 5.5v16a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z"/><path d="M8.5 10h15M12.5 4.5L14 10"/><path d="M16 25.5v-10M16 18l-2.4-2M16 18l2.4-2M16 21l-2.4-2M16 21l2.4-2M16 24l-2.4-2M16 24l2.4-2"/></svg>
```

`sauce-ketchup`

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 3h3l1 4h-5z"/><path d="M12 7h8a2.5 2.5 0 0 1 2.5 2.5V25a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3V9.5A2.5 2.5 0 0 1 12 7z"/><circle cx="16" cy="19" r="3"/><path d="M16 16v-1.3M14.5 15.2l1.5.8 1.5-.8"/></svg>
```

`frozen-peas`

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5h14v22H7z"/><path d="M7 8h14M7 24h14"/><circle cx="10.4" cy="16" r="1.7"/><circle cx="14" cy="16" r="1.7"/><circle cx="17.6" cy="16" r="1.7"/><path d="M26 3.5v6M23.4 5l5.2 3M28.6 5l-5.2 3"/></svg>
```

## 7. Catalogue

514 symbols in 21 groups: 492 for food and drink, among them the regional group 7.21 for Austria and Switzerland, and 22 for the household (7.20). English names follow British usage. A brief that starts with a form name in code type uses that form from section 4; every other brief is a free drawing.

### 7.1 Vegetables · Gemüse (57)

Drawn loose and whole unless stated.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `veg-potato` | potatoes | Kartoffeln (AT Erdäpfel) | Lumpy oval, tilted, with three small eye dots |
| `veg-sweet-potato` | sweet potatoes | Süßkartoffeln | Long tuber pointed at both ends, two short skin dashes |
| `veg-onion` | onions | Zwiebeln | Bulb with a pointed top tuft and root whiskers, two skin curves |
| `veg-red-onion` | red onions | rote Zwiebeln | Onion cut in half, cut face forward, three concentric rings |
| `veg-shallot` | shallots | Schalotten | Two small round bulbs side by side, each with a ridge line and root tuft |
| `veg-spring-onion` | spring onions (US scallions) | Frühlingszwiebeln (Lauchzwiebeln, AT Jungzwiebeln) | Two thin stalks with small bulbs and root hairs, tops split into leaves |
| `veg-leek` | leeks | Lauch (Porree) | One thick straight stalk, root hairs below, three flat leaves fanning on top |
| `veg-garlic` | garlic | Knoblauch | Whole bulb with a pinched stem, two curves marking the cloves |
| `veg-ginger` | ginger | Ingwer | Knobbly root with three rounded lobes and two short ring dashes |
| `veg-carrot` | carrots | Karotten (Möhren, CH Rüebli) | Tapered root pointing down-left, feathery leaves on top, two skin dashes |
| `veg-parsnip` | parsnips | Pastinaken | Root with wide flat shoulders and a long thin tail, short leaf stubs |
| `veg-celery` | celery | Staudensellerie | Three ribbed stalks joined at the base, small leaves on top |
| `veg-celeriac` | celeriac | Knollensellerie | Rough globe with root stubs below and cut stalk stumps on top |
| `veg-beetroot` | beetroot (US beets) | Rote Bete (AT Rote Rübe, CH Randen) | Round root with a thin tail and two leafy stalks |
| `veg-radish` | radishes | Radieschen | Bunch of three small round roots, leaves above, thin tails below |
| `veg-swede` | swede (US rutabaga) | Steckrübe (Kohlrübe) | Wide top-shaped root with a neck stump and a line across the upper third |
| `veg-tomato` | tomatoes | Tomaten (AT Paradeiser) | Round, slightly wider than tall, star-shaped calyx on top |
| `veg-cherry-tomato` | cherry tomatoes | Cherrytomaten (Kirschtomaten) | Vine stem with four small tomatoes hanging from it |
| `veg-cucumber` | cucumber | Salatgurke (Gurke) | Long, slightly curved cylinder lying diagonally, three small dots |
| `veg-pepper` | peppers (US bell peppers) | Paprika | Blocky three-lobed body with a curved stem |
| `veg-chilli` | chillies | Chilischoten (Peperoni) | Thick curved pod with a separate calyx cap and a curled stem |
| `veg-courgette` | courgette (US zucchini) | Zucchini (CH Zucchetti) | Straight cylinder, thicker at one end, angular stem stub, two long stripes |
| `veg-aubergine` | aubergine (US eggplant) | Aubergine (AT Melanzani) | Teardrop body, wide at the bottom, leafy pointed cap and stem |
| `veg-broccoli` | broccoli | Brokkoli | Thick stalk branching into a cloud-shaped crown |
| `veg-cauliflower` | cauliflower | Blumenkohl (AT Karfiol) | Bumpy round head sitting in three cupped leaves |
| `veg-white-cabbage` | white cabbage | Weißkohl (Weißkraut, CH Kabis) | Round head with two overlapping leaf lines wrapping from the base |
| `veg-red-cabbage` | red cabbage | Rotkohl (Blaukraut, CH Rotkabis) | Round cabbage head with three offset leaf curves and a short core stub at the bottom |
| `veg-savoy-cabbage` | savoy cabbage | Wirsing (AT Kohl) | Round head with a crinkled 10-lobe outline and one Y-shaped vein |
| `veg-pointed-cabbage` | pointed cabbage (sweetheart cabbage) | Spitzkohl | Cone-shaped head, point up, two wrapping leaf lines |
| `veg-chinese-cabbage` | Chinese leaf (US napa cabbage) | Chinakohl | Tall barrel-shaped head with long vertical ribs and a wavy top |
| `veg-pak-choi` | pak choi (US bok choy) | Pak Choi | Three upright spoon-shaped leaves fanning from one base, with a midrib |
| `veg-kale` | kale | Grünkohl (CH Federkohl) | Single leaf with a thick midrib and a tightly frilled edge |
| `veg-brussels-sprouts` | Brussels sprouts | Rosenkohl (AT Kohlsprossen) | Three tiny cabbage heads in a triangle, one leaf line each |
| `veg-kohlrabi` | kohlrabi | Kohlrabi | Globe with four thin leaf stalks rising from its upper sides |
| `veg-spinach` | spinach | Spinat | Two overlapping spade-shaped leaves with centre veins |
| `veg-chard` | chard | Mangold (CH Krautstiel) | One large crinkled leaf on a wide flat stalk drawn as two lines |
| `veg-lettuce` | lettuce | Kopfsalat | Loose round head, outer leaves opening with wavy edges |
| `veg-iceberg` | iceberg lettuce | Eisbergsalat | Tight smooth ball with three crisp overlapping leaf edges |
| `veg-rocket` | rocket (US arugula) | Rucola | Three long lobed leaves fanned from one point |
| `veg-lambs-lettuce` | lamb’s lettuce | Feldsalat (AT Vogerlsalat, CH Nüsslisalat) | Rosette of five small spoon-shaped leaves from a root tip |
| `veg-salad-mix` | mixed salad leaves | Salatmischung | `bag-pillow`, glyph: two overlapping leaves |
| `veg-mushroom` | mushrooms | Champignons (Pilze) | Domed cap on a short stem, a smaller mushroom beside it |
| `veg-green-beans` | green beans | grüne Bohnen (AT Fisolen) | Three long slim pods lying parallel, pointed tips |
| `veg-peas` | peas | Erbsen | Open pod showing four round peas |
| `veg-sugar-snap` | sugar snap peas (mangetout) | Zuckerschoten (CH Kefen) | Two flat closed pods with small bumps and a curled tip |
| `veg-sweetcorn` | sweetcorn (corn on the cob) | Maiskolben (Mais) | Pointed cob with a coarse 2x2 kernel grid, two husk leaves at the base |
| `veg-asparagus` | asparagus | Spargel | Three spears tied with a band, scaled tips |
| `veg-fennel` | fennel | Fenchel | Wide layered bulb with three cut stalks and feathery fronds |
| `veg-pumpkin` | pumpkin (squash) | Kürbis (Hokkaido) | Flattened globe with vertical ribs and a thick stem |
| `veg-butternut` | butternut squash | Butternut-Kürbis | Pear shape with a long neck and a small stem |
| `veg-avocado` | avocado | Avocado | Halved pear shape with a large round stone |
| `veg-sprouts` | bean sprouts | Sprossen (Mungbohnensprossen) | Four thin curly shoots, each with a small bean head |
| `veg-chanterelles` | chanterelles | Pfifferlinge (AT Eierschwammerl, CH Eierschwämme) | Two funnel-shaped caps with wavy rims and forked ridges running down thick stems; unlike `veg-mushroom`, no domed cap |
| `veg-soup-greens` | soup vegetables | Suppengrün | Bunch tied with string: one leek, one carrot and one celery stalk with leaves |
| `veg-turnip` | turnips | Speiserüben (Mairüben, Navets) | Round root with a flat top, a thin tail and a short leaf stub, two arcs near the top; round with a tail, unlike the top-shaped `veg-swede` |
| `veg-chicory` | chicory (US endive) | Chicorée (CH Endivien) | Slim spindle of tightly wrapped leaves with flared tips and three vertical veins |
| `veg-artichoke` | artichokes | Artischocken | Round bud of overlapping pointed scales on a short stem |

### 7.2 Fruit · Obst (30)

Drawn whole, or halved where the inside tells it apart.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `fruit-apple` | apples | Äpfel | Round with a dip on top, short stem and one leaf |
| `fruit-pear` | pears | Birnen | Bell shape with a narrow top, tilted stem and one leaf |
| `fruit-banana` | bananas | Bananen | Two curved bananas joined at the stem |
| `fruit-orange` | oranges | Orangen | Circle with a navel dot, a stem point and three pore dots |
| `fruit-mandarin` | mandarins (clementines, satsumas) | Mandarinen (Clementinen) | Flattened round fruit with a leaf, one peeled segment beside it |
| `fruit-lemon` | lemons | Zitronen | Pointed oval with a nipple at each end, tilted |
| `fruit-lime` | limes | Limetten | Half fruit face-on, thin rind, six segments |
| `fruit-grapefruit` | grapefruit | Grapefruit | Large half face-on with a thick double rind and eight segments |
| `fruit-grapes` | grapes | Weintrauben (Trauben) | Triangular cluster of round grapes with a stem and one leaf |
| `fruit-strawberry` | strawberries | Erdbeeren | Heart-shaped berry with a leafy cap and seed dots |
| `fruit-raspberry` | raspberries | Himbeeren | Cone of small round drupelets with a hollow top rim |
| `fruit-blueberry` | blueberries | Heidelbeeren (Blaubeeren) | Three round berries, each with a small star-shaped crown |
| `fruit-blackberry` | blackberries | Brombeeren | Oval cluster of drupelets with a leafy cap and stem |
| `fruit-redcurrant` | redcurrants | Johannisbeeren (AT Ribisel) | Short strig stem with five large berries |
| `fruit-cherry` | cherries | Kirschen | Two cherries on long joined stems with one leaf |
| `fruit-plum` | plums | Pflaumen (Zwetschgen) | Oval with a cleft line from top to bottom and a short stem |
| `fruit-peach` | peaches | Pfirsiche | Round with a curved cleft from the top and one leaf |
| `fruit-nectarine` | nectarines | Nektarinen | Round fruit cut in half, showing the ridged stone |
| `fruit-apricot` | apricots | Aprikosen (AT Marillen) | Two small fruits, one halved with a smooth almond-shaped stone |
| `fruit-melon` | melon | Honigmelone (Melone) | Oval melon with a net pattern, a cut wedge in front |
| `fruit-watermelon` | watermelon | Wassermelone | Triangular slice with a rind band and seed dots |
| `fruit-pineapple` | pineapple | Ananas | Oval body with a diamond grid and a spiky leaf crown |
| `fruit-mango` | mango | Mango | Asymmetric kidney-shaped oval with a small stem |
| `fruit-kiwi` | kiwi | Kiwi | Half fruit face-on: oval, pale core, ring of seed dots |
| `fruit-pomegranate` | pomegranate | Granatapfel | Round fruit with a flared crown, a cut window showing seeds |
| `fruit-fig` | figs | Feigen | Teardrop with a short neck, a cut half showing seeds |
| `fruit-persimmon` | persimmon (Sharon fruit) | Kaki (Sharon) | Squat round fruit with a flat four-lobed calyx |
| `fruit-passion-fruit` | passion fruit | Passionsfrucht (Maracuja) | Halved round fruit with a thick shell and seed dots in the pulp |
| `fruit-coconut` | coconut | Kokosnuss | Half shell with a thick wall, three hair dashes outside |
| `fruit-rhubarb` | rhubarb | Rhabarber | Three long stalks, one with a large crinkled leaf |

### 7.3 Fresh herbs · Frische Kräuter (12)

Each herb needs its own leaf shape; a generic sprig is not enough.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `herb-basil` | basil | Basilikum | Sprig with two pairs of broad, cupped oval leaves |
| `herb-parsley` | parsley | Petersilie (CH Peterli) | Sprig with flat three-lobed leaves on forked stems |
| `herb-coriander` | coriander (US cilantro) | Koriander | Sprig with rounded, scalloped fan leaves on thin stems |
| `herb-chives` | chives | Schnittlauch | Fan of five curved stems tied with a wide band, short root ends |
| `herb-dill` | dill | Dill | Feathery frond: one stem with fine branching hairs |
| `herb-mint` | mint | Minze | Sprig with paired serrated leaves and visible veins |
| `herb-rosemary` | rosemary | Rosmarin | Straight woody stem with short needle leaves on both sides |
| `herb-thyme` | thyme | Thymian | Thin branching stem with tiny paired round leaves |
| `herb-sage` | sage | Salbei | Two long oval leaves with a pebbled dot texture and a centre vein |
| `herb-lemongrass` | lemongrass | Zitronengras | Two stiff stalks with layered bulb ends and cut tops |
| `herb-curry-leaves` | curry leaves | Curryblätter | Thin curved stem with five pairs of small slim pointed leaves |
| `herb-kaffir-lime-leaves` | kaffir lime leaves (makrut) | Kaffirlimettenblätter (Limettenblätter) | Double leaf: two lobes joined in an hourglass shape with one centre vein |

### 7.4 Bread and bakery · Brot und Backwaren (22)

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `bread-loaf` | bread | Brot | Oval crusty loaf with three diagonal slashes |
| `bread-sliced` | sliced bread (toast bread) | Toastbrot | Square tin loaf with the end slice leaning forward |
| `bread-wholemeal` | wholemeal bread | Vollkornbrot | Brick-shaped loaf with one cut slice, mark: wholegrain |
| `bread-rye` | rye bread | Roggenbrot (Schwarzbrot, Pumpernickel) | Round domed loaf with a cross-hatch pattern on top |
| `bread-rolls` | bread rolls | Brötchen (AT Semmeln, CH Brötli) | Round roll with one long slash, a second roll behind |
| `bread-baguette` | baguette | Baguette | Long thin loaf lying diagonally with four slashes |
| `bread-pretzel` | pretzel | Brezel (Laugenbrezel) | Classic knot with three holes and salt dots |
| `bread-croissant` | croissants | Croissants (CH Gipfeli) | Crescent with five rolled segments |
| `bread-wraps` | wraps (tortillas) | Tortilla-Wraps | Stack of three thin discs, the top one with a folded edge |
| `bread-flatbread` | flatbread (pitta) | Fladenbrot (Pitabrot) | Oval flat bread with a diamond pattern and seed dots |
| `bread-naan` | naan | Naan-Brot | Teardrop flat bread with blister circles |
| `bread-burger-buns` | burger buns | Burgerbrötchen | Domed bun split into two halves, sesame dots on top |
| `bread-crispbread` | crispbread | Knäckebrot | Two overlapping rectangles with rows of dimples |
| `bread-bagel` | bagels | Bagels | Ring with a centre hole and seed dots |
| `bread-crumpets` | crumpets | Crumpets | Thick disc seen at an angle, top covered in holes |
| `bread-rusks` | rusks | Zwieback | Two upright toast-shaped rusk slices with a rounded wider top, the back one leaning, three pore dots on the front one |
| `bread-part-baked` | part-baked rolls | Aufbackbrötchen | `bag-pillow`, glyph: bread roll |
| `bread-cake` | cake | Kuchen | Wedge of layer cake with one line of filling |
| `bread-muffin` | muffins | Muffins | Fluted paper case with a domed top spilling over the rim, three crumb dots |
| `bread-doughnut` | doughnuts | Donuts (Berliner, Krapfen) | Ring doughnut seen at a slant with an icing line and three sprinkle dashes |
| `bread-danish` | Danish pastries | Plundergebäck (Plunder, Teilchen) | Square pastry with the corners folded to the centre and one round fruit circle in the middle |
| `bread-pizza-base` | pizza bases | Pizzaböden | Top-down round base with a bumpy crust edge, an inner ring and three short docking dashes |

### 7.5 Dairy and eggs · Milchprodukte und Eier (21)

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `dairy-milk` | milk | Milch | `carton-gable`, glyph: drop |
| `dairy-oat-drink` | oat drink (oat milk) | Haferdrink (Hafermilch) | `carton-brick`, glyph: oat spikelet |
| `dairy-plant-drink` | plant-based drink (soya, almond) | Pflanzendrink (Soja, Mandel) | `carton-brick`, glyph: drop, mark: plant-based |
| `dairy-butter` | butter | Butter | Block on a flat butter dish, one rolled curl on top |
| `dairy-margarine` | margarine (spread) | Margarine | `tub`, low and wide, lid lifted at one corner |
| `dairy-cream` | cream (single, cooking) | Sahne (Kochsahne, AT Obers, CH Rahm) | `pot`, glyph: drop |
| `dairy-whipping-cream` | double cream (US heavy cream) | Schlagsahne (AT Schlagobers, CH Vollrahm) | `pot`, glyph: whipped swirl with a peak |
| `dairy-sour-cream` | soured cream | saure Sahne (Schmand, AT Sauerrahm) | `tub`, glyph: spoon |
| `dairy-creme-fraiche` | crème fraîche | Crème fraîche | `tub`, lid off, a rounded dollop above the rim |
| `dairy-yoghurt` | natural yoghurt | Naturjoghurt (Joghurt) | `pot`, no glyph |
| `dairy-greek-yoghurt` | Greek yoghurt | griechischer Joghurt | `tub`, glyph: one square spiral |
| `dairy-fruit-yoghurt` | fruit yoghurt | Fruchtjoghurt | `pot`, glyph: strawberry |
| `dairy-quark` | quark | Quark (AT Topfen) | `tub`, lid peeled back, a smooth mound inside |
| `dairy-skyr` | skyr | Skyr | Tall cup with a heaped top and a spoon leaning out; not the `pot` form, unlike the yoghurt and cream pots |
| `dairy-buttermilk` | buttermilk | Buttermilch | `carton-brick`, glyph: small butter block |
| `dairy-kefir` | kefir | Kefir | `bottle-pet`, glyph: three bubbles |
| `dairy-eggs` | eggs | Eier | Open egg box with three eggs visible |
| `dairy-custard` | custard | Vanillesauce (Vanillesoße) | Small jug with a thick drip at the spout |
| `dairy-ghee` | ghee (clarified butter) | Butterschmalz (Ghee) | `jar`, glyph: one drop above a small butter cube |
| `dairy-dessert` | chilled dessert (mousse, pudding) | Pudding (Dessert, Mousse, Götterspeise) | `pot`, wide, a dollop with one cherry above the rim |
| `dairy-milkshake` | flavoured milk (milkshake) | Milchshake (Milchmischgetränk, Trinkmilch) | `carton-gable`, small, a bent straw in the top, glyph: two bubbles |

### 7.6 Cheese · Käse (18)

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `cheese-cheddar` | Cheddar (hard cheese) | Cheddar (Hartkäse) | Rectangular block with one slice cut and leaning |
| `cheese-gouda` | Gouda | Gouda | Round wheel with rounded edges and one wedge cut out |
| `cheese-emmental` | Emmental | Emmentaler | Wedge with four round holes |
| `cheese-mountain` | Gruyère (mountain cheese) | Bergkäse (Gruyère, Greyerzer) | Wedge of a cheese wheel: curved rind edge on top, flat cut face with two small cracks |
| `cheese-parmesan` | Parmesan | Parmesan | Chunk with a flat dotted rind strip along the base and two granule dots |
| `cheese-grated` | grated cheese | geriebener Käse (Reibekäse) | Heap of seven curly shreds on a short base line, no bag |
| `cheese-sliced` | sliced cheese | Scheibenkäse | Three thin square cheese slices fanned like cards, the front one with two round holes |
| `cheese-mozzarella` | mozzarella | Mozzarella | Smooth ball inside a knotted bag of liquid |
| `cheese-feta` | feta | Feta (Hirtenkäse) | Cube block with a crumbled corner and two crumbs |
| `cheese-halloumi` | halloumi | Halloumi (Grillkäse) | Thick slab in 3/4 view with three diagonal grill marks on the top face |
| `cheese-cream-cheese` | cream cheese (soft cheese) | Frischkäse | `tub`, glyph: butter knife |
| `cheese-cottage` | cottage cheese | Hüttenkäse (körniger Frischkäse) | `tub`, lid off, a heaped surface of small bubbles |
| `cheese-mascarpone` | mascarpone | Mascarpone | `tub`, glyph: piped swirl |
| `cheese-ricotta` | ricotta | Ricotta | Dome with ridged basket lines |
| `cheese-goat` | goat’s cheese | Ziegenkäse | Log with one round slice cut off |
| `cheese-camembert` | Camembert (Brie) | Camembert (Brie) | Round flat cheese in an open box, one wedge cut |
| `cheese-blue` | blue cheese | Blauschimmelkäse | Wedge with irregular veins and dots |
| `cheese-block` | cheese (any) | Käse (Käsestück) | Long cheese brick in 3/4 view with one cut line across the front; no board or knife |

### 7.7 Meat and poultry · Fleisch und Geflügel (33)

Show the cut, not the packaging, except for mince.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `meat-chicken-breast` | chicken breast | Hähnchenbrust (AT Hühnerbrust, CH Pouletbrust) | Smooth teardrop fillet, thick at one end, one muscle line |
| `meat-chicken-thighs` | chicken thighs (drumsticks) | Hähnchenschenkel | Drumstick with a knobbed bone end |
| `meat-whole-chicken` | whole chicken | ganzes Hähnchen | Trussed bird from the side: round body, leg and wing tucked in |
| `meat-turkey` | turkey breast | Putenbrust (Truthahn) | Pear-shaped breast slice with fibre dashes and a second slice arc behind it |
| `meat-beef-mince` | minced beef (US ground beef) | Rinderhackfleisch (AT Faschiertes) | Shallow tray with a mound of wavy strands |
| `meat-mixed-mince` | mixed mince (pork and beef) | gemischtes Hackfleisch | Shallow tray, mound half wavy strands and half dots |
| `meat-steak` | beef steak | Rindersteak | Steak with a fat rim along one side and marbling dashes |
| `meat-stewing-beef` | stewing beef | Rindergulasch | Three angular meat chunks with short fibre dashes |
| `meat-roast` | roasting joint | Braten (Rinderbraten, Schweinebraten) | Cylinder joint tied with three strings |
| `meat-pork-chop` | pork chops | Schweinekoteletts | Broad flat chop, wide at the top with a narrower lobe below, a fat line along the top edge and one short bone dash |
| `meat-schnitzel` | escalope (schnitzel) | Schnitzel | Wide flat wavy-edged cutlet with four crumb dots and a lemon wedge |
| `meat-pork-fillet` | pork fillet (tenderloin) | Schweinefilet | Tapered tenderloin log with an elliptical cut face, and one thick medallion beside it |
| `meat-lamb` | lamb chops | Lammkoteletts (Lamm) | Cutlet: rounded meat with a fat line on the far side and a long cleaned bone growing out of its narrow end |
| `meat-sausages` | sausages | Bratwürste | Two fat links joined by a twist |
| `meat-frankfurters` | frankfurters (hot dogs) | Wiener Würstchen (AT Frankfurter, CH Wienerli) | Pair of long thin sausages, slightly curved, joined at one end |
| `meat-bacon` | bacon | Bacon (Frühstücksspeck) | Two wavy rashers with a stripe of fat along each |
| `meat-lardons` | bacon lardons | Speckwürfel (Schinkenwürfel) | Small pile of short rectangular strips |
| `meat-ham` | cooked ham (sliced) | Kochschinken | Three round slices fanned, each with a thin fat rim |
| `meat-cured-ham` | cured ham (prosciutto) | Rohschinken (Parmaschinken) | Whole ham leg on the bone, narrow at the hock end |
| `meat-salami` | salami | Salami | Slim sausage stick with a string tie and loop, a cut slice with fat dots beside it |
| `meat-chorizo` | chorizo | Chorizo | Horseshoe-shaped sausage tied with string at both ends, one fat dot |
| `meat-cold-cuts` | sliced sausage (cold cuts) | Aufschnitt (Lyoner, Fleischwurst) | Three round slices fanned, speckled, no rim |
| `meat-liver-sausage` | liver sausage (pâté) | Leberwurst (Pastete) | Short fat sausage with a clip at one end and a cut face at the other, a spreading knife beside it |
| `meat-burger` | burger patties | Burger-Patties | Two round patties stacked, grill lines on the top one |
| `meat-meatballs` | meatballs | Fleischbällchen (Frikadellen) | Three plain balls in a triangle on a wavy sauce line, no texture dots |
| `meat-pork` | pork (shoulder, loin) | Schweinefleisch (Schweinenacken, Schweinelachs) | Chunky boneless joint with a wavy rind line along the top and one round bone cut on the end face; unlike `meat-roast`, no strings |
| `meat-lamb-mince` | minced lamb (US ground lamb) | Lammhack (Lammhackfleisch) | Shallow tray, mound of wavy strands with one short rib bone leaning on it; the bone tells it from `meat-beef-mince` |
| `meat-poultry-mince` | minced chicken (minced turkey) | Hähnchenhack (Putenhack, Geflügelhack) | Shallow tray, mound of wavy strands with one small feather lying on it; the feather tells it from the other minces. Chicken and turkey mince look the same on the shelf, so both names share this row |
| `meat-pork-belly` | pork belly | Schweinebauch (Bauchfleisch) | Thick rectangular slab with four wavy layers of fat and meat and a scored rind along the top; thick, unlike the thin rashers of `meat-bacon` |
| `meat-veal` | veal | Kalbfleisch (Kalbsschnitzel, Kalbsgulasch) | Cross-cut shank slice, offset bone ring with a marrow dot and one muscle seam |
| `meat-duck-breast` | duck breast | Entenbrust (Entenbrustfilet, Magret) | Wide oval fillet with a fat cap scored in a diamond grid, two lines each way |
| `meat-chicken-wings` | chicken wings | Hähnchenflügel (Chicken Wings) | Plump drumette joined at an angle to a flat wingette with two bone lines and a pointed tip; no V shape |
| `meat-spare-ribs` | spare ribs | Spareribs (Rippchen) | Flat rack with a bumpy top edge, four rounded bone ends on the top long side only, three curved rib lines inside |

### 7.8 Fish and seafood · Fisch und Meeresfrüchte (10)

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `fish-salmon` | salmon fillet | Lachsfilet | Fillet portion with a skin line and chevron flake lines |
| `fish-smoked-salmon` | smoked salmon | Räucherlachs | A folded slice and a rolled rosette, mark: smoked |
| `fish-white-fish` | white fish fillet (cod, haddock) | Weißfischfilet (Kabeljau, Seelachs) | Long tapering fillet, plain, with two flake curves |
| `fish-whole` | whole fish (trout, sea bream) | ganzer Fisch (Forelle, Dorade) | Fish from the side with eye, gill curve, fins and a forked tail |
| `fish-prawns` | prawns (US shrimp) | Garnelen (CH Crevetten) | Curled prawn with a segmented tail, legs and antennae |
| `fish-mussels` | mussels | Miesmuscheln | Two shells, one open showing the meat |
| `fish-herring` | pickled herring (rollmops) | Hering (Matjes, Rollmops) | Rolled fillet held by a cocktail stick |
| `fish-smoked-mackerel` | smoked mackerel | geräucherte Makrele | Whole fish with wavy back stripes, mark: smoked |
| `fish-squid` | squid (calamari) | Tintenfisch (Calamari) | Tube body with two triangular fins at the tip and a tuft of curly tentacles |
| `fish-crab-sticks` | crab sticks (surimi) | Krabbensticks (Surimi) | Three slim rolled sticks, each with a spiral cut end and one stripe along the side |

### 7.9 Chilled and plant-based · Kühlregal und pflanzliche Produkte (15)

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `chill-tofu` | tofu | Tofu | Smooth block with one cube cut off |
| `chill-plant-mince` | plant-based mince | veganes Hack | Shallow tray with a mound of wavy strands, mark: plant-based |
| `chill-veggie-burger` | veggie burgers | vegetarische Burger | Round patty with vegetable dots, mark: plant-based |
| `chill-houmous` | houmous (hummus) | Hummus | `tub`, round, lid off, swirled surface with one chickpea |
| `chill-fresh-pasta` | fresh pasta | frische Pasta | Nest of coiled ribbon strands |
| `chill-filled-pasta` | filled pasta (tortellini, ravioli) | Tortellini (Ravioli, Maultaschen) | One square ravioli and one dome-shaped half-moon with an inner arc |
| `chill-gnocchi` | gnocchi | Gnocchi | Three small ridged ovals |
| `chill-spaetzle` | spaetzle | Spätzle (CH Knöpfli) | Pile of short irregular squiggles |
| `chill-puff-pastry` | puff pastry | Blätterteig | Rolled sheet partly unrolled, layered lines at the edge |
| `chill-shortcrust` | shortcrust pastry | Mürbeteig | Flat disc with a rolling pin lying across it |
| `chill-pizza-dough` | pizza dough | Pizzateig | Round dough bowl with a smooth dome rising above the rim |
| `chill-ready-meal` | ready meal | Fertiggericht | Shallow two-compartment tray with a film lid half peeled and one steam curl |
| `chill-sandwich` | sandwich | Sandwich (belegtes Brot) | Sandwich cut diagonally, one half leaning on the other, showing a filling wave and a leaf layer |
| `chill-pie` | savoury pie (quiche) | Quiche (Pie, Blätterteigtasche) | Round pie in a fluted tin, crimped rim, a cross-shaped steam slit in the lid |
| `chill-potato-salad` | potato salad (coleslaw, deli salad) | Kartoffelsalat (Krautsalat, Nudelsalat) | `tub`, lid off, heaped with small cubes and one chive sprig on top |

### 7.10 Pasta, rice and pulses · Nudeln, Reis und Hülsenfrüchte (28)

Pasta is drawn by its shape; rice, grains and pulses are told apart by the glyph on the bag.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `grain-spaghetti` | spaghetti | Spaghetti | Bundle of straight strands tied in the middle with a band |
| `grain-penne` | penne (short pasta) | Penne (Makkaroni) | Three ridged tubes with diagonal cut ends |
| `grain-fusilli` | fusilli | Fusilli (Spirelli) | Two corkscrew spirals |
| `grain-tagliatelle` | tagliatelle (ribbon pasta) | Bandnudeln (Tagliatelle) | One wide ribbon folded in a zigzag |
| `grain-lasagne` | lasagne sheets | Lasagneplatten | Three stacked rectangles with wavy long edges |
| `grain-egg-noodles` | egg noodles | Mie-Nudeln | Square block of wavy dried noodles |
| `grain-rice-noodles` | rice noodles | Reisnudeln | Skein of thin straight noodles folded into a loop and tied |
| `grain-instant-noodles` | instant noodles | Instantnudeln | Cup with the lid half peeled, wavy noodles showing |
| `grain-rice` | rice (long-grain, basmati, brown, wild, risotto, pudding) | Reis (Langkorn, Basmati, Vollkorn-, Wild-, Risotto-, Milchreis) | `bag-pillow`, glyph: three long grains |
| `grain-couscous` | couscous | Couscous | `box`, glyph: mound of fine dots |
| `grain-bulgur` | bulgur | Bulgur | Bowl heaped with small angular cracked-wheat chunks |
| `grain-quinoa` | quinoa | Quinoa | Sprout with a cluster of tiny rings as the seed head and two leaves |
| `grain-polenta` | polenta (cornmeal) | Polenta (Maisgrieß) | Cooking pot with a wooden spoon and a heaped top |
| `grain-semolina` | semolina | Grieß | `bag-paper`, glyph: wheat ear over a row of dots |
| `grain-barley` | pearl barley | Graupen (Rollgerste) | `bag-pillow`, glyph: barley ear with long awns |
| `grain-lentils` | lentils (green, brown, red) | Linsen (Teller-, rote Linsen) | `bag-pillow`, glyph: two flat ovals and one seen edge-on |
| `grain-dried-beans` | dried beans (kidney, white, black) | getrocknete Bohnen (auch schwarze Bohnen) | `bag-pillow`, glyph: two kidney shapes |
| `grain-dried-chickpeas` | dried chickpeas | Kichererbsen (getrocknet) | `bag-pillow`, glyph: two round peas with a small beak |
| `grain-instant-mash` | instant mash | Kartoffelpüree (Pulver) | `box`, glyph: potato with a swirl |
| `grain-dumpling-mix` | potato dumpling mix | Kloßteig (Knödel) | Bowl with two round potato dumplings and steam |
| `grain-pasta` | pasta (dried) | Nudeln (Teigwaren) | `box`, glyph: two bow-tie pasta |
| `grain-wholewheat-pasta` | wholewheat pasta | Vollkornnudeln | `box`, glyph: two bow-tie pasta, mark: wholegrain; the dots tell it from `grain-pasta` |
| `grain-udon` | udon noodles | Udon-Nudeln | Three thick straight noodles side by side, ends cut flat, loosely tied with a band; fewer and thicker than the strands of `grain-spaghetti` |
| `grain-soba` | soba noodles | Soba-Nudeln | Flat bundle of thin straight noodles lying on a slatted rectangular mat, a band around one end |
| `grain-ramen` | ramen noodles | Ramen-Nudeln | Deep bowl with a wavy noodle mound over the rim and two chopsticks laid across; no lid, unlike `grain-instant-noodles` |
| `grain-millet` | millet | Hirse | Small tied sack of millet: flared neck with a tie line, five grain dots |
| `grain-rice-paper` | rice paper | Reispapier | Two stacked round sheets, the top one with a fine grid and one curled edge |
| `grain-microwave-rice` | microwave rice (pouch) | Express-Reis (Mikrowellenreis) | Flat pouch with crimped top and bottom edges, a small round steam vent and one steam curl above |

### 7.11 Baking · Backzutaten (32)

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `bake-flour` | plain flour (US all-purpose flour) | Weizenmehl (Type 405) | `bag-paper`, glyph: wheat ear |
| `bake-self-raising-flour` | self-raising flour | Mehl mit Backpulver | `bag-paper`, glyph: wheat ear with an upward arrow |
| `bake-bread-flour` | strong bread flour | Brotmehl (Type 550) | `bag-paper`, glyph: small loaf |
| `bake-wholemeal-flour` | wholemeal flour | Vollkornmehl | `bag-paper`, glyph: wheat ear, mark: wholegrain |
| `bake-spelt-flour` | spelt flour | Dinkelmehl | `bag-paper`, glyph: slim ear with long upright awns |
| `bake-rye-flour` | rye flour | Roggenmehl | `bag-paper`, glyph: drooping bearded ear |
| `bake-cornflour` | cornflour (US cornstarch) | Speisestärke (Maisstärke) | `box`, glyph: corn kernel with dots |
| `bake-sugar` | sugar (granulated, caster) | Zucker | `bag-paper`, glyph: two sugar cubes |
| `bake-brown-sugar` | brown sugar | brauner Zucker (Rohrzucker) | `bag-paper`, glyph: segment of sugar cane |
| `bake-icing-sugar` | icing sugar (US powdered sugar) | Puderzucker (AT Staubzucker) | `box`, glyph: cloud of dots |
| `bake-vanilla-sugar` | vanilla sugar | Vanillezucker | `sachet`, glyph: one large vanilla pod and speckles |
| `bake-baking-powder` | baking powder | Backpulver | `sachet`, glyph: risen muffin |
| `bake-bicarbonate` | bicarbonate of soda (US baking soda) | Natron | `box`, glyph: three rising bubbles above a wavy fizz line |
| `bake-dried-yeast` | dried yeast | Trockenhefe | `sachet`, glyph: dough ball with an upward arrow |
| `bake-fresh-yeast` | fresh yeast | frische Hefe (AT Germ) | Small wrapped cube with one crumbled corner |
| `bake-vanilla-extract` | vanilla extract | Vanilleextrakt | `bottle`, small, glyph: two crossed vanilla pods |
| `bake-cocoa` | cocoa powder | Kakaopulver (Backkakao) | `box`, glyph: cocoa pod |
| `bake-cooking-chocolate` | cooking chocolate | Zartbitterschokolade (Kuvertüre) | Single chocolate bar with a snapped corner and a grid of squares |
| `bake-chocolate-chips` | chocolate chips | Schokotropfen | Three teardrop chips with curled tips |
| `bake-ground-almonds` | ground almonds | gemahlene Mandeln | `bag-pillow`, glyph: almond with dots |
| `bake-desiccated-coconut` | desiccated coconut | Kokosraspel | `bag-pillow`, glyph: coconut half with shreds |
| `bake-gelatine` | gelatine | Gelatine | `box`, glyph: wobbly jelly dome |
| `bake-breadcrumbs` | breadcrumbs | Semmelbrösel (Paniermehl) | `box`, glyph: bread slice with crumbs |
| `bake-custard-powder` | custard powder | Puddingpulver | `sachet`, glyph: fluted pudding mould |
| `bake-marzipan` | marzipan | Marzipan | Log with one slice cut off, an almond beside it |
| `bake-jam-sugar` | jam sugar | Gelierzucker | `bag-paper`, glyph: small jar |
| `bake-yeast` | yeast | Hefe | Small bowl of granules with a spoon and three bubble rings rising; for the generic item, unlike the sachet of `bake-dried-yeast` and the cube of `bake-fresh-yeast` |
| `bake-vanilla` | vanilla (pods) | Vanille (Vanilleschote) | Two vanilla pods tied with string, one split open showing seed dots |
| `bake-sprinkles` | sprinkles (cake decorations) | Zuckerstreusel (Streudekor) | `jar-spice`, glyph: five short dashes and two dots |
| `bake-cake-mix` | cake mix | Backmischung (Kuchenmischung) | `box`, glyph: cupcake case |
| `bake-sweetener` | sweetener | Süßstoff (Süßstofftabletten) | Small round tablet dispenser with a hole in the lid and three round tablets falling |
| `bake-sugar-cubes` | sugar cubes | Würfelzucker (Zuckerwürfel) | Open box with a row of three cubes inside and a pair of sugar tongs lifting a fourth; the box tells it from `frozen-ice-cubes` |

### 7.12 Tins and jars · Konserven und Gläser (32)

The container says how it is preserved; the glyph says what is inside.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `tin-chopped-tomatoes` | chopped tomatoes (tinned) | gehackte Tomaten (Dose) | `tin`, glyph: tomato |
| `tin-passata` | passata | passierte Tomaten | `carton-brick`, glyph: tomato |
| `tin-tomato-puree` | tomato purée (US tomato paste) | Tomatenmark | `tube`, glyph: tomato |
| `tin-baked-beans` | baked beans | Baked Beans | `tin`, glyph: two beans over a wavy line |
| `tin-kidney-beans` | beans (kidney, white, cannellini, butter beans) | Bohnen (Kidney-, weiße Bohnen) | `tin`, glyph: two kidney shapes |
| `tin-chickpeas` | chickpeas (tinned) | Kichererbsen (Dose) | `tin`, glyph: two round peas with a small beak |
| `tin-sweetcorn` | sweetcorn (tinned) | Mais (Dose) | `tin`, glyph: corn cob |
| `tin-tuna` | tuna | Thunfisch (Dose) | `tin`, half height, glyph: fish |
| `tin-sardines` | sardines | Sardinen (Ölsardinen) | `tin-flat`, glyph: one small fish |
| `tin-anchovies` | anchovies | Sardellen | `jar`, small, glyph: one rolled fillet with a tail |
| `tin-coconut-milk` | coconut milk | Kokosmilch | `tin`, glyph: coconut half with a drop |
| `tin-olives` | olives | Oliven | `jar`, glyph: two olives, one with a centre dot |
| `tin-gherkins` | gherkins (pickles) | Gewürzgurken (Essiggurken, Cornichons) | `jar`, glyph: one bumpy gherkin |
| `tin-sauerkraut` | sauerkraut | Sauerkraut | `jar`, glyph: tangle of fine shreds |
| `tin-red-cabbage` | red cabbage (jar) | Rotkohl (Glas) | `jar`, glyph: half cabbage swirl |
| `tin-beetroot` | pickled beetroot | Rote Bete (Glas) | `jar`, glyph: one slice with rings |
| `tin-capers` | capers | Kapern | `jar`, small, glyph: three small buds |
| `tin-sun-dried-tomatoes` | sun-dried tomatoes | getrocknete Tomaten | `jar`, glyph: wrinkled tomato half |
| `tin-fruit` | tinned fruit (peaches, pineapple) | Obstkonserve (Pfirsiche, Ananas) | `tin`, glyph: peach half with its stone |
| `tin-apple-sauce` | apple sauce | Apfelmus | `jar`, glyph: apple |
| `tin-soup` | tinned soup | Dosensuppe (Eintopf) | `tin`, glyph: steaming bowl |
| `tin-pesto` | pesto | Pesto | `jar`, small, glyph: basil leaf |
| `tin-pasta-sauce` | pasta sauce | Tomatensauce (Glas) | `jar`, glyph: tomato with a basil leaf |
| `tin-curry-paste` | curry paste | Currypaste | `jar`, small, glyph: one curved chilli with a stem |
| `tin-condensed-milk` | condensed milk (evaporated milk) | Kondensmilch | `tin`, half height, glyph: drop |
| `tin-artichoke-hearts` | artichoke hearts | Artischockenherzen | `jar`, glyph: one halved artichoke heart with layered scale lines |
| `tin-vegetables` | tinned vegetables (peas, carrots) | Gemüsekonserve (Erbsen und Karotten, Dosengemüse) | `tin`, glyph: a diagonal carrot and two stacked peas |
| `tin-mackerel` | tinned mackerel | Makrelenfilets (Dose) | `tin-flat`, glyph: fish with three wavy stripes on its back, unlike the plain fish of `tin-sardines` |
| `tin-sour-cherries` | sour cherries (jar) | Schattenmorellen (Sauerkirschen, Glas) | `jar`, glyph: two cherries on joined stems |
| `tin-roasted-peppers` | roasted peppers (jar) | gegrillte Paprika (Antipasti, Paprika im Glas) | `jar`, glyph: one lying pepper with a stem, a lobe line and a grill curve |
| `tin-salsa` | salsa | Salsa (Dip) | `jar`, glyph: triangular tortilla chip dipping into a dollop |
| `tin-baby-food` | baby food (pouch, jar) | Babynahrung (Quetschbeutel, Gläschen, Babybrei) | Upright pouch with a screw spout at the top and a small spoon in front |

### 7.13 Oils, vinegars and sauces · Öle, Essig und Saucen (33)

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `sauce-olive-oil` | olive oil | Olivenöl | `bottle`, glyph: olive on a twig |
| `sauce-sunflower-oil` | sunflower oil (vegetable oil) | Sonnenblumenöl (Pflanzenöl) | `bottle`, glyph: sunflower head |
| `sauce-rapeseed-oil` | rapeseed oil (US canola oil) | Rapsöl | `bottle`, glyph: four-petal flower |
| `sauce-sesame-oil` | sesame oil | Sesamöl | `bottle`, small, glyph: three seeds |
| `sauce-coconut-oil` | coconut oil | Kokosöl | `jar`, glyph: whole coconut with three eye dots and a highlight arc |
| `sauce-vinegar` | vinegar (white wine, malt) | Essig (Weißweinessig, Branntweinessig) | `bottle`, glyph: drop with a zigzag beside it |
| `sauce-balsamic` | balsamic vinegar | Balsamico-Essig | `bottle`, squat with a cork, glyph: small barrel |
| `sauce-cider-vinegar` | cider vinegar | Apfelessig | `bottle`, glyph: apple |
| `sauce-soy` | soy sauce | Sojasauce | Small waisted bottle with a flat two-spout cap |
| `sauce-fish-sauce` | fish sauce | Fischsauce | `bottle`, glyph: small fish |
| `sauce-oyster` | oyster sauce | Austernsauce | `bottle`, glyph: oyster shell |
| `sauce-worcestershire` | Worcestershire sauce | Worcestersauce | `bottle`, slim, with a paper wrap tied at the neck |
| `sauce-ketchup` | ketchup | Ketchup | `bottle-squeeze`, glyph: tomato |
| `sauce-mustard` | mustard | Senf | `tube`, glyph: three seeds |
| `sauce-mayonnaise` | mayonnaise | Mayonnaise | `jar`, glyph: egg |
| `sauce-tartare` | tartare sauce | Remoulade | `jar`, glyph: one diagonal gherkin with three bump dots |
| `sauce-hot` | hot sauce (sriracha) | scharfe Sauce (Sriracha) | `bottle-squeeze`, glyph: flame |
| `sauce-bbq` | barbecue sauce | Barbecuesauce | `bottle`, glyph: grill grate |
| `sauce-sweet-chilli` | sweet chilli sauce | Sweet-Chili-Sauce | `bottle`, glyph: chilli with seed dots |
| `sauce-dressing` | salad dressing | Salatdressing | `bottle`, glyph: salad leaf |
| `sauce-tahini` | tahini | Tahini (Sesammus) | `jar`, glyph: three seeds and a drop |
| `sauce-horseradish` | horseradish sauce | Meerrettich (AT Kren) | `jar`, small, glyph: tapered root |
| `sauce-liquid-seasoning` | liquid seasoning | Würze (Flüssigwürze) | Small square bottle with a long neck and a dropper cap |
| `sauce-lemon-juice` | lemon juice | Zitronensaft | Lemon-shaped squeeze bottle with a screw cap |
| `sauce-hoisin` | hoisin sauce | Hoisinsauce | `jar`, glyph: pastry brush with one drip |
| `sauce-teriyaki` | teriyaki sauce | Teriyakisauce | `bottle`, glyph: skewer with two glazed chunks |
| `sauce-mirin` | mirin | Mirin (Reiswein) | `bottle`, slim, glyph: one rice grain and a drop |
| `sauce-miso` | miso paste | Misopaste (Miso) | `tub`, glyph: small bowl with two steam wisps |
| `sauce-gochujang` | gochujang | Gochujang (koreanische Chilipaste) | `tub`, glyph: chilli beside one soybean |
| `sauce-harissa` | harissa | Harissa (Harissapaste) | `tube`, glyph: chilli; the tube tells it from `tin-curry-paste` |
| `sauce-lime-juice` | lime juice | Limettensaft | Round lime-shaped squeeze bottle with a screw cap and one leaf; round, unlike the pointed `sauce-lemon-juice` |
| `sauce-oil-spray` | oil spray | Sprühöl (Öl-Spray) | Slim can with a button nozzle and three mist dots |
| `sauce-cooking-sauce` | cooking sauce (stir-in sauce) | Fertigsauce (Kochsauce, Rahmsauce) | `jar`, glyph: ladle with one drip |

### 7.14 Spices and seasonings · Gewürze und Würzmittel (35)

Whole spices are drawn as themselves; ground ones go in the spice jar.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `spice-salt` | salt | Salz | Shaker with a domed perforated top, three grains falling |
| `spice-pepper` | black pepper | schwarzer Pfeffer | Pepper mill with a crank arm and ball knob on top, grains inside |
| `spice-paprika` | paprika | Paprikapulver (edelsüß) | `jar-spice`, glyph: pepper pod |
| `spice-chilli-flakes` | chilli flakes | Chiliflocken | One curved chilli pepper with a stem and a scatter of seven flake dots beneath it, no jar |
| `spice-cayenne` | chilli powder (cayenne) | Cayennepfeffer (Chilipulver) | `jar-spice`, glyph: flame |
| `spice-curry` | curry powder | Currypulver | `jar-spice`, glyph: small mound with one leaf |
| `spice-cumin` | ground cumin | Kreuzkümmel (Cumin) | `jar-spice`, glyph: two straight ridged seeds |
| `spice-caraway` | caraway | Kümmel | `jar-spice`, glyph: two crescent seeds |
| `spice-coriander` | ground coriander | Koriander (gemahlen) | `jar-spice`, glyph: three round ridged seeds |
| `spice-turmeric` | turmeric | Kurkuma | `jar-spice`, glyph: short knobbly root with rings |
| `spice-ginger` | ground ginger | Ingwer (gemahlen) | `jar-spice`, glyph: branched root |
| `spice-cinnamon` | cinnamon | Zimt | Two rolled sticks tied with string |
| `spice-nutmeg` | nutmeg | Muskatnuss | Whole oval nut with net lines beside a small grater |
| `spice-cloves` | cloves | Nelken (Gewürznelken) | Two parallel cloves, each with a ball head, a collar line and a tapering shaft |
| `spice-cardamom` | cardamom | Kardamom | Two ridged pods, one split open with seeds |
| `spice-oregano` | oregano | Oregano | `jar-spice`, glyph: sprig with small paired oval leaves |
| `spice-marjoram` | marjoram | Majoran | `jar-spice`, glyph: sprig ending in a round bud |
| `spice-mixed-herbs` | mixed herbs (Italian, herbes de Provence) | Kräuter der Provence (italienische Kräuter) | `jar-spice`, glyph: two different leaves |
| `spice-bay` | bay leaves | Lorbeerblätter | Two long pointed leaves with centre veins, crossed |
| `spice-garlic-granules` | garlic granules | Knoblauchpulver | `jar-spice`, glyph: garlic bulb |
| `spice-garam-masala` | garam masala | Garam Masala | `jar-spice`, glyph: star anise |
| `spice-stock-cubes` | stock cubes | Brühwürfel (CH Bouillonwürfel, AT Suppenwürfel) | Two isometric cubes, one large and one small, side by side |
| `spice-stock-powder` | vegetable stock powder (bouillon) | Gemüsebrühe (Pulver) | `tub`, glyph: carrot |
| `spice-liquid-stock` | liquid stock | Fond (flüssige Brühe) | `jar`, glyph: steaming pot |
| `spice-gravy` | gravy granules | Bratensauce (Bratensoße, Pulver) | `tub`, tall, glyph: gravy boat |
| `spice-seasoning-mix` | seasoning mix (sachet) | Gewürzmischung (Würzmischung, Tüte) | `sachet`, glyph: frying pan |
| `spice-chicken-broth` | chicken broth (stock) | Hühnerbrühe (Hühnerfond, Hühnerbrühwürfel) | `carton-brick`, glyph: drumstick |
| `spice-beef-broth` | beef broth (stock) | Rinderbrühe (Rinderfond, Rinderbrühwürfel) | `carton-brick`, glyph: straight bone with two knobs at each end |
| `spice-star-anise` | star anise | Sternanis | Eight-pointed star pod with a small ring in the centre and a short curved stem |
| `spice-saffron` | saffron | Safran (Safranfäden) | Small three-petal crocus bloom with three long curled threads reaching up |
| `spice-fennel-seeds` | fennel seeds | Fenchelsamen (Fenchelsaat) | `jar-spice`, glyph: two slim ridged oval seeds |
| `spice-mustard-seeds` | mustard seeds | Senfkörner (Senfsaat) | `jar-spice`, glyph: cluster of five dots |
| `spice-allspice` | allspice | Piment (Nelkenpfeffer, Neugewürz) | Three round berries, each with a small crown ring, and a stem bit |
| `spice-sumac` | sumac | Sumach (Sumak) | `jar-spice`, glyph: upright cone of berry dots on a stem |
| `spice-zaatar` | za’atar | Za’atar (Zatar) | `jar-spice`, glyph: thyme sprig over three dots |

### 7.15 Breakfast and spreads · Frühstück und Aufstriche (15)

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `brek-oats` | porridge oats | Haferflocken | `bag-paper`, glyph: oat spikelet |
| `brek-muesli` | muesli | Müsli | `box`, glyph: bowl with flakes |
| `brek-granola` | granola | Knuspermüsli (Granola) | `bag-pillow`, glyph: three bumpy clusters |
| `brek-cornflakes` | cornflakes (cereal) | Cornflakes (Cerealien) | `box`, glyph: bowl with a spoon |
| `brek-wheat-biscuits` | wheat biscuit cereal | Weizen-Vollkorn-Biskuits | Two oblong biscuits with rounded ends and a woven hatch |
| `brek-jam` | jam | Marmelade (Konfitüre) | `jar` with a cloth cover tied over the lid, glyph: strawberry |
| `brek-marmalade` | marmalade | Orangenmarmelade | `jar`, glyph: orange slice |
| `brek-honey` | honey | Honig | `jar`, glyph: three honeycomb cells |
| `brek-chocolate-spread` | chocolate spread | Nuss-Nougat-Creme | `jar`, glyph: hazelnut |
| `brek-peanut-butter` | peanut butter | Erdnussbutter (Erdnussmus) | `jar`, glyph: peanut in its shell |
| `brek-maple-syrup` | maple syrup | Ahornsirup | `bottle` with a small loop handle at the neck, glyph: maple leaf |
| `brek-golden-syrup` | golden syrup | Zuckerrübensirup (Rübenkraut) | `tin`, lever lid, one drip running down the side |
| `brek-yeast-extract` | yeast extract | Hefeextrakt | Squat jar with a label band and a spoon leaning out |
| `brek-agave-syrup` | agave syrup | Agavendicksaft (Agavensirup) | `bottle`, glyph: three pointed leaves fanned from a base |
| `brek-lemon-curd` | lemon curd | Lemon Curd (Zitronencreme) | `jar`, small, glyph: lemon slice with a spoon |

### 7.16 Nuts, seeds and dried fruit · Nüsse, Samen und Trockenfrüchte (22)

Drawn loose, two or three pieces, so the shape of the nut or seed is the symbol.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `nut-almonds` | almonds | Mandeln | Two teardrop nuts with fine grooves |
| `nut-walnuts` | walnuts | Walnüsse | Whole shell with a seam, and a half showing the lobed kernel |
| `nut-hazelnuts` | hazelnuts | Haselnüsse | Round nut with a pale cap and a pointed tip, a second one in its frilly husk |
| `nut-cashews` | cashews | Cashewkerne | Two kidney-curved nuts |
| `nut-peanuts` | peanuts | Erdnüsse | Waisted shell with a net texture, one opened showing two nuts |
| `nut-pistachios` | pistachios | Pistazien | Two half-open shells with the kernel showing |
| `nut-pine-nuts` | pine nuts | Pinienkerne | Small pine cone with three slim seeds beside it |
| `nut-mixed` | mixed nuts | Nussmischung | Three nuts, no bag: almond with a centre line, hazelnut with a cap line, round shelled nut with a seam |
| `nut-sunflower-seeds` | sunflower seeds | Sonnenblumenkerne | Three striped teardrop seeds |
| `nut-pumpkin-seeds` | pumpkin seeds | Kürbiskerne | Three flat pointed ovals with a rim line |
| `nut-sesame` | sesame seeds | Sesam | Scatter of seven tiny teardrops |
| `nut-chia` | chia seeds | Chiasamen | Low mound heaped with seed dots, a few more dots along the base |
| `nut-linseed` | linseed (flaxseed) | Leinsamen | Three plump flat teardrop seeds, each with a short highlight line |
| `nut-raisins` | raisins (sultanas) | Rosinen (Sultaninen) | Three wrinkled ovals, one with a stem bit |
| `nut-dried-apricots` | dried apricots | getrocknete Aprikosen | Whole apricot with a top notch and seam, plus a cut half showing the pit ring |
| `nut-dates` | dates | Datteln | Two long ovals with wrinkle lines, one on a stem |
| `nut-dried-cranberries` | dried cranberries | getrocknete Cranberrys | Three wrinkled ovals, each with a short crease, plus two loose dots |
| `nut-prunes` | prunes | Trockenpflaumen | One large tilted prune with four short wrinkle strokes and a short stem |
| `nut-pecans` | pecans | Pekannüsse (Pecannüsse) | Smooth oblong nut with a pointed tip and one long groove, beside a shelled half with a wavy lobed edge |
| `nut-poppy-seeds` | poppy seeds | Mohn (Mohnsamen, Backmohn) | Upright poppy pod with a flat disc crown with star ticks, two meridian lines, a stalk, and three seed dots spilling below, clearly separate |
| `nut-chestnuts` | chestnuts | Maronen (Esskastanien, CH Marroni) | One spiky open husk with a glossy nut showing and one loose nut with a tip tuft |
| `nut-dried-figs` | dried figs | getrocknete Feigen | Two flat pear-shaped figs, one with a short stem and a small cross scoring on top |

### 7.17 Snacks and sweets · Snacks und Süßes (14)

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `snack-crisps` | crisps (US chips) | Chips (Kartoffelchips) | `bag-pillow`, torn open at the top, two wavy crisps above |
| `snack-tortilla-chips` | tortilla chips | Tortilla-Chips (Nachos) | Three triangles with dots and a small dip bowl |
| `snack-popcorn` | popcorn | Popcorn | Striped tub overflowing with popped kernels |
| `snack-pretzel-sticks` | pretzel sticks | Salzstangen | Bowl with three straight sticks and two salt dots |
| `snack-crackers` | crackers | Cracker | Two squares with scalloped edges and docking holes |
| `snack-rice-cakes` | rice cakes | Reiswaffeln | Stack of three thick discs with a bubbly texture |
| `snack-biscuits` | biscuits (US cookies) | Kekse (CH Guetzli) | Round biscuit with a bite out and chip dots, a fluted biscuit behind |
| `snack-chocolate` | chocolate bar | Schokolade (Tafel) | Bar half unwrapped, foil folded back, grid of squares |
| `snack-sweets` | sweets (gummies) | Fruchtgummi (Gummibärchen) | Gummy bear with a wrapped sweet beside it |
| `snack-cereal-bars` | cereal bars | Müsliriegel | Rectangular bar with an oat texture, wrapper half open |
| `snack-chewing-gum` | chewing gum | Kaugummi | Slim flat pack with one stick pulled half out and one small bubble |
| `snack-pralines` | chocolates (pralines) | Pralinen (Konfekt) | Open flat box with a row of three round chocolates in cases, one with a swirl |
| `snack-liquorice` | liquorice | Lakritz | Flat spiral wheel with a short loose end and one small diamond |
| `snack-peanut-puffs` | peanut puffs | Erdnussflips | Torn-open bag with three thick C-shaped puffs above; thick and curved, unlike the wavy crisps of `snack-crisps` |

### 7.18 Frozen · Tiefkühlkost (18)

Every symbol in this group carries the frozen mark, except the three kinds of ice.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `frozen-peas` | frozen peas | TK-Erbsen | `bag-pillow`, glyph: three peas in a row, mark: frozen |
| `frozen-spinach` | frozen spinach | TK-Spinat (Rahmspinat) | `box`, glyph: spinach leaf, mark: frozen |
| `frozen-veg-mix` | frozen mixed vegetables | TK-Gemüsemischung | `bag-pillow`, glyph: carrot and two peas, mark: frozen |
| `frozen-berries` | frozen berries | TK-Beeren | `bag-pillow`, glyph: two berries, one with a crown, mark: frozen |
| `frozen-chips` | oven chips (US fries) | Pommes frites (TK) | `bag-pillow`, glyph: three chips, mark: frozen |
| `frozen-roesti` | hash browns (rösti) | Rösti (Kartoffelpuffer) | Two ovals with a shredded texture, mark: frozen |
| `frozen-pizza` | frozen pizza | Tiefkühlpizza | `box-flat`, glyph: pizza with one slice line, mark: frozen |
| `frozen-fish-fingers` | fish fingers (US fish sticks) | Fischstäbchen | Three crumbed bars side by side, mark: frozen |
| `frozen-fish` | frozen fish fillets | TK-Fischfilet | `box`, glyph: fillet, mark: frozen |
| `frozen-prawns` | frozen prawns | TK-Garnelen | `bag-pillow`, glyph: prawn, mark: frozen |
| `frozen-chicken-nuggets` | chicken nuggets | Chicken Nuggets | Three irregular lumps with crumb dots, mark: frozen |
| `frozen-herbs` | frozen herbs | TK-Kräuter | `box`, small, glyph: herb sprig, mark: frozen |
| `frozen-ice-cream` | ice cream | Eis (Speiseeis, CH Glace) | `tub`, lid off, one scoop above the rim |
| `frozen-ice-lollies` | ice lollies | Eis am Stiel | Lolly on a stick with a bite out of one corner |
| `frozen-ice-cubes` | ice cubes | Eiswürfel | Three cubes with highlight lines |
| `frozen-garlic-bread` | garlic bread | Knoblauchbrot (Kräuterbaguette) | Half baguette with diagonal slashes and one garlic clove beside it, mark: frozen |
| `frozen-ready-meal` | frozen ready meal | Tiefkühl-Fertiggericht | Shallow two-compartment tray with a lid, mark: frozen; the snowflake tells it from `chill-ready-meal` |
| `frozen-edamame` | edamame | Edamame (TK) | `bag-pillow`, glyph: slim pod with three round beans and a fuzz dash, mark: frozen |

### 7.19 Drinks · Getränke (29)

No brand shapes: bottles and cans use the generic forms only.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `drink-water` | still water | stilles Wasser | `bottle-pet`, glyph: one wave line |
| `drink-sparkling-water` | sparkling water | Mineralwasser (Sprudel) | `bottle-pet`, glyph: three rising bubbles |
| `drink-orange-juice` | orange juice | Orangensaft | `carton-brick`, glyph: orange slice |
| `drink-apple-juice` | apple juice | Apfelsaft | `carton-brick`, glyph: apple |
| `drink-apple-spritzer` | apple spritzer | Apfelschorle | `bottle-pet`, glyph: apple with bubbles |
| `drink-squash` | squash (cordial) | Sirup (Fruchtsirup) | `bottle`, wide body, glyph: berry with a drop |
| `drink-smoothie` | smoothie | Smoothie | `bottle`, small with a wide cap, glyph: banana |
| `drink-cola` | cola | Cola | `can`, glyph: slanted band with two bubbles |
| `drink-lemonade` | lemonade (fizzy drinks) | Limonade | `bottle-pet`, glyph: lemon slice with bubbles |
| `drink-energy` | energy drink | Energydrink | `can`, slim, glyph: lightning bolt |
| `drink-coffee` | coffee (ground, beans) | Kaffee (gemahlen, Bohnen) | `bag-pillow`, glyph: coffee bean |
| `drink-instant-coffee` | instant coffee | löslicher Kaffee (Instantkaffee) | `jar`, glyph: coffee bean with granule dots |
| `drink-coffee-pods` | coffee capsules (pods) | Kaffeekapseln (Pads) | Three capsules: short truncated cones with flat tops |
| `drink-tea` | tea (black) | schwarzer Tee | Tea bag with a string and a plain tag |
| `drink-herbal-tea` | herbal tea (fruit tea) | Kräutertee (Früchtetee) | Tea bag with a string, a camomile flower beside it |
| `drink-green-tea` | green tea | grüner Tee | `box`, glyph: two tea leaves and a bud |
| `drink-hot-chocolate` | hot chocolate | Trinkschokolade (Kakaopulver) | `tin`, lever lid, glyph: steaming mug |
| `drink-beer` | beer (lager, alcohol-free beer) | Bier (alkoholfreies Bier) | Long-neck bottle with a crown cap and a plain label band |
| `drink-red-wine` | red wine | Rotwein | `bottle`, high square shoulders, glyph: grape bunch |
| `drink-white-wine` | white wine | Weißwein | `bottle`, long sloping shoulders, glyph: grape leaf |
| `drink-sparkling-wine` | sparkling wine (prosecco, champagne) | Sekt (Prosecco, Champagner) | `bottle`, sloping shoulders, mushroom cork and wire cage |
| `drink-cider` | cider | Cidre (Apfelwein) | `can`, glyph: apple |
| `drink-spirits` | spirits (gin, vodka, whisky) | Spirituosen (Gin, Wodka, Whisky) | Short square-shouldered bottle with a stopper |
| `drink-iced-tea` | iced tea | Eistee | `bottle-pet`, glyph: lemon slice and one ice cube |
| `drink-tonic` | tonic water (mixers) | Tonic Water (Bitter Lemon, Ginger Ale) | `can`, slim, glyph: lime wheel and three bubbles |
| `drink-rose-wine` | rosé wine | Roséwein (Rosé) | `bottle`, gently sloping shoulders, glyph: one open rose; the shoulders tell it from red and white |
| `drink-liqueur` | liqueur | Likör | Round-bodied bottle with a short neck and a cork, a small stemmed glass beside it |
| `drink-fortified-wine` | sherry (port) | Sherry (Portwein, Likörwein) | Heavy bottle with round shoulders, a thick T-shaped cork and a band line on the neck |
| `drink-sports` | sports drink | Sportgetränk (Isotonisches Getränk) | `bottle-pet`, pull-up sports cap, glyph: lightning bolt |

### 7.20 Household · Haushalt (22)

Not pantry items, but they turn up on shopping lists. Draw these last.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `home-kitchen-roll` | kitchen roll (US paper towels) | Küchenrolle (CH Haushaltspapier) | Upright roll with one sheet hanging, perforation dashes |
| `home-toilet-roll` | toilet roll | Toilettenpapier | Roll seen at an angle with the tube visible, one sheet hanging |
| `home-tissues` | tissues | Taschentücher | Box with a tissue pulled up through the slot |
| `home-napkins` | napkins | Servietten | Napkin holder (open box) with three fanned napkin sheets standing in it |
| `home-washing-up-liquid` | washing-up liquid (US dish soap) | Spülmittel (CH Abwaschmittel) | `bottle-squeeze`, glyph: droplet with one bubble |
| `home-dishwasher-tablets` | dishwasher tablets | Spülmaschinentabs | Oblong two-part tablet with a core dot, plus a sparkle star |
| `home-sponges` | sponges | Schwämme | Rectangular sponge with a scourer layer and holes |
| `home-bin-bags` | bin bags | Müllbeutel (AT Müllsack, CH Abfallsack) | Tied bag with two drawstring ears |
| `home-cling-film` | cling film (US plastic wrap) | Frischhaltefolie | `box-flat`, a sheet pulled out with a wavy edge |
| `home-foil` | aluminium foil | Alufolie | `box-flat`, a crinkled sheet pulled out with a sparkle |
| `home-baking-paper` | baking paper (US parchment paper) | Backpapier | Roll partly unrolled with one biscuit on the sheet |
| `home-freezer-bags` | freezer bags | Gefrierbeutel | Zip bag with a seal line, mark: frozen |
| `home-coffee-filters` | coffee filters | Kaffeefilter | Cone-shaped filter paper with a crimped seam |
| `home-laundry-detergent` | laundry detergent | Waschmittel | Jug bottle with a handle and dosing cap, glyph: shirt |
| `home-cleaner` | all-purpose cleaner | Allzweckreiniger | Trigger spray bottle |
| `home-hand-soap` | hand soap | Handseife | Pump dispenser bottle |
| `home-cat-food` | cat food | Katzenfutter | `tin`, half height, glyph: cat head |
| `home-dog-food` | dog food | Hundefutter | `tin`, glyph: bone |
| `home-toilet-cleaner` | toilet cleaner | WC-Reiniger | Bottle with a bent angled neck and a nozzle, glyph: drop |
| `home-fabric-softener` | fabric softener | Weichspüler | Jug bottle with a handle and a dosing cap, glyph: flower; the flower tells it from `home-laundry-detergent` |
| `home-cleaning-cloths` | cleaning cloths | Putztücher (Spültücher, Mikrofasertücher) | Two stacked folded cloths with a stitched edge and a wavy corner |
| `home-cat-litter` | cat litter | Katzenstreu (Klumpstreu) | `bag-paper`, glyph: three granules and a paw print |

### 7.21 Austria and Switzerland · Österreich und Schweiz (16)

Products that exist only, or almost only, in Austria and Switzerland. No brands and no brand-shaped packs. Their words for common items (Topfen, Erdäpfel, Rüebli) stay search terms on the rows above. Draw these with the regional group, after the main run.

| ID | English | German | Draw |
| --- | --- | --- | --- |
| `atch-butterzopf` | braided bread (Butterzopf) | Butterzopf (Zopf, Sonntagszopf) | Oval loaf with a three-strand plait twisting along the top and one glaze dash |
| `atch-nussgipfel` | nut crescent pastry | Nussgipfel | Smooth crescent with no segments, a nut kernel on top, glaze dots and one curled end; no segments, unlike `bread-croissant` |
| `atch-birnbrot` | pear bread | Birnbrot (Birnenbrot, Früchtebrot) | Round-ended crusty loaf with a score pattern and one slice cut off showing fruit dots |
| `atch-landjaeger` | Landjäger | Landjäger | Two flat pressed sausages hanging side by side from one string loop, two dashes each |
| `atch-cervelat` | cervelat | Cervelat (Klöpfer) | Plump sausage with a string loop at one end and a cross-cut at the other |
| `atch-kaesekrainer` | cheese sausage (Käsekrainer) | Käsekrainer | Curved fat sausage with a flat diagonal cut end showing cheese dots |
| `atch-buendnerfleisch` | air-dried beef (Bündnerfleisch) | Bündnerfleisch | Four very thin rectangular slices fanned, each with a marbling dash; rectangular, unlike the round slices of `meat-ham` |
| `atch-tete-de-moine` | Tête de Moine | Tête de Moine (Mönchskopf) | Small drum of cheese with a lace rosette of curled shavings on top |
| `atch-appenzeller` | Appenzeller | Appenzeller | Whole wheel with a rind band and one small herb sprig leaning on it, no wedge cut |
| `atch-raclette` | raclette cheese | Raclette-Käse (Raclette, Schweizer Raclette) | Half wheel with the cut face to the front, one drop melting from its edge onto a small pan |
| `atch-fondue-mix` | cheese fondue mix | Käsefondue (Fertigfondue, Fondue-Mischung) | `bag-pillow`, glyph: fondue pot with a long fork holding a bread cube |
| `atch-liptauer` | Liptauer | Liptauer (Liptauer Aufstrich) | `tub`, glyph: pepper pod with three dots |
| `atch-pumpkin-seed-oil` | pumpkin seed oil | Kürbiskernöl (Steirisches Kürbiskernöl) | `bottle`, glyph: one pumpkin seed above a drop |
| `atch-birchermuesli` | Bircher muesli | Birchermüesli (Bircher Müesli) | `pot`, wide, glyph: apple half with two oat flakes |
| `atch-powidl` | plum spread (Powidl) | Powidl (Pflaumenmus, Zwetschgenmus) | `jar`, glyph: one plum with a leaf |
| `atch-mozartkugeln` | Mozart balls | Mozartkugeln | Two round chocolates, one in a foil twist with fringed ends, one cut open showing three ring layers |

## 8. Market notes

All symbols are drawn for both markets. The app can hide a symbol’s item from suggestions and onboarding where it is uncommon.

- **Mainly United Kingdom (19):** `veg-swede`, `veg-parsnip`, `bread-crumpets`, `bread-naan`, `dairy-custard`, `bake-self-raising-flour`, `bake-custard-powder`, `tin-baked-beans`, `spice-gravy`, `spice-garam-masala`, `brek-wheat-biscuits`, `brek-marmalade`, `brek-golden-syrup`, `brek-yeast-extract`, `drink-squash`, `drink-cider`, `brek-lemon-curd`, `sauce-oil-spray`, `chill-pie`.
- **Mainly Germany (28):** `veg-kohlrabi`, `veg-pointed-cabbage`, `veg-lambs-lettuce`, `bread-pretzel`, `bread-rusks`, `bread-part-baked`, `dairy-quark`, `meat-cold-cuts`, `meat-liver-sausage`, `chill-spaetzle`, `grain-semolina`, `grain-dumpling-mix`, `bake-vanilla-sugar`, `bake-fresh-yeast`, `bake-jam-sugar`, `tin-sauerkraut`, `tin-red-cabbage`, `tin-apple-sauce`, `sauce-tartare`, `sauce-liquid-seasoning`, `spice-caraway`, `spice-marjoram`, `snack-pretzel-sticks`, `drink-apple-spritzer`, `veg-soup-greens`, `tin-sour-cherries`, `snack-peanut-puffs`, `chill-potato-salad`.
- **Mainly Austria and Switzerland (16):** all `atch-` rows of group 7.21.
- **Onboarding staples (30):** `spice-salt`, `spice-pepper`, `sauce-olive-oil`, `sauce-sunflower-oil`, `sauce-vinegar`, `bake-flour`, `bake-sugar`, `bake-baking-powder`, `grain-rice`, `grain-spaghetti`, `grain-penne`, `veg-onion`, `veg-garlic`, `veg-potato`, `dairy-butter`, `dairy-milk`, `dairy-eggs`, `tin-chopped-tomatoes`, `tin-tomato-puree`, `spice-stock-cubes`, `spice-paprika`, `spice-oregano`, `sauce-mustard`, `sauce-ketchup`, `sauce-soy`, `brek-oats`, `brek-honey`, `brek-jam`, `drink-coffee`, `drink-tea`. These are the staples the pantry is seeded with, so they are drawn right after the pilot.

## 9. Order of work, delivery and acceptance

**Order**

1. **Pilot, 31 symbols.** One symbol for each form: `tin-chopped-tomatoes`, `tin-sardines`, `brek-honey`, `spice-paprika`, `sauce-olive-oil`, `sauce-ketchup`, `drink-water`, `drink-cola`, `dairy-milk`, `tin-passata`, `bake-flour`, `grain-rice`, `brek-muesli`, `frozen-pizza`, `dairy-quark`, `dairy-yoghurt`, `sauce-mustard`, `bake-baking-powder`. 13 free drawings: `fruit-apple`, `veg-carrot`, `veg-onion`, `veg-tomato`, `veg-broccoli`, `herb-basil`, `bread-loaf`, `dairy-butter`, `dairy-eggs`, `cheese-emmental`, `meat-chicken-thighs`, `fish-whole`, `grain-spaghetti`. Done: the style was approved on 19 December 2026 as specified in §3.
2. **Catalogue check.** Before batch 2: compare the catalogue with the ONS and Destatis baskets, add rows for generic app items that have none, and add the Austria and Switzerland group.
3. **Onboarding staples.** The remaining symbols from the list in section 8. The new symbols go live in the app after this batch.
4. **All other groups** in catalogue order, household included.

Batch 2 was shown on a contact sheet and approved. On 20 December 2026 the product owner dropped the per-group approval: the remaining groups are drawn in one parallel run and ship when every script check passes. The drawing agents still render their own contact sheets and apply the neighbour test.

On 20 December 2026 the product owner rated the reviewers' redraw candidates on a ratings page: 75 marked for a redraw, 67 kept as drawn. A bag glyph cannot show which rice, bean or lentil is inside, so each of these shares one symbol: `grain-rice` covers brown, wild, risotto and pudding rice, `grain-lentils` covers red lentils, and `grain-dried-beans` covers black beans. Tinned white beans share `tin-kidney-beans` for the same reason. That removes 7 rows (521 to 514).

**Delivery**

- **Files.** One SVG per symbol in a `symbols` folder, named by ID.
- **Manifest.** A `symbols.json` with one entry per symbol: `id`, `group`, `en`, `de`, `form` (or `null` for a free drawing) and `marks`.
- **Contact sheets.** One image per group showing every symbol at 24, 32 and 64 pt, in Ink on Paper and in dark mode.

```json
{"id": "tin-chopped-tomatoes", "group": "tin", "en": "chopped tomatoes (tinned)", "de": "gehackte Tomaten (Dose)", "form": "tin", "marks": []}
```

**Checks a script can run**

- The file name matches an ID in this catalogue, and every ID has a file.
- The root element is exactly the one in section 3.
- Only allowed elements and attributes occur.
- All geometry lies between 2.9 and 29.1.
- The element and byte budgets hold.
- A symbol that names a form contains that form’s geometry, allowing for the shift that a mark causes and for the size words.
- No two files have the same content.

**Checks a reviewer makes**

- **Neighbour test.** On the 24 pt contact sheet, every symbol can be told apart from the others in its group.
- **Naming test.** Shown ten random symbols from a group without labels, a reviewer picks the right name from the group’s list for at least eight.
- **Family test.** Symbols from different groups look like one set: same line, same level of detail, same visual size.
- **Dark mode.** Nothing closes up or disappears on the dark background.

## 10. Open questions

All decided in the pilot review of 19 December 2026.

- [x] **Check against the official baskets.** Now, before batch 2. Missing items join the catalogue as rows in their groups.
- [ ] **Line-by-line basket check.** The check of 19 December 2026 added 49 rows but ran on the ONS 2026 article and general knowledge of both baskets: the ONS item annex was not fetched and the Destatis Wägungsschema PDF could not be read. Default: compare both item lists line by line before the last batch.
- [x] **Household group.** In the main run, in catalogue order.
- [x] **Austria and Switzerland.** Products that exist only there get symbols in a group of their own. Their words for common items stay search terms.
- [x] **United States.** Items sold only there come with a US launch. Until then they are out of scope.
- [x] **Buy instead of draw.** Draw everything.
- [x] **Symbols in the shopping list.** Add them at 24 pt after a design check.
- [x] **Growing the set.** Review the most frequent unmatched items every quarter, and offer an in-app “suggest a symbol” link.
- [x] **Pot form.** The lifted tab read as a straw, so the form has none (§4).
- [x] **Letter fallback.** One large letter in the text colour, no circle (§2).
- [x] **Generic items.** Generic app items such as pasta and cheese get rows of their own.
- [x] **Until a symbol is drawn.** The item kept its aisle icon. Moot since 20 December 2026: every symbol is drawn and the aisle icons are removed.

## Sources

Checked 19 December 2026.

- [Bring! catalogue size, reported by a developer](https://github.com/FrankAndreas/family-meal-planner/issues/70) and [the list of Bring! locales](https://github.com/rkorell/MMM-Bring).
- [KitchenOwl default items](https://github.com/TomBursch/kitchenowl-backend/pull/67) (494 strings), [licence](https://github.com/TomBursch/kitchenowl) and [the notice on its Icons8 symbols](https://github.com/TomBursch/kitchenowl/tree/main/icons).
- [Lucide icon categories](https://lucide.dev/icons/): 88 food and beverage icons.
- [Iconify list of icon sets](https://icon-sets.iconify.design/): Tabler Icons under MIT, OpenMoji under CC BY-SA 4.0.
- [Food and drink emoji](https://emojis.wiki/food-and-drink-category/): over 130.
- [ONS, UK consumer price inflation basket of goods and services: 2026](https://www.ons.gov.uk/economy/inflationandpriceindices/articles/ukconsumerpriceinflationbasketofgoodsandservices/2026).
- [Destatis, Verbraucherpreisindex](https://www.destatis.de/DE/Themen/Wirtschaft/Preise/Verbraucherpreisindex/_inhalt.html): about 700 goods types.
- [Instacart dataset size, as described by the faker-grocery package](https://pypi.org/project/faker-grocery/).
