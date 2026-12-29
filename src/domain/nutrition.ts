// Nutrition: grams per line, per-serving values, the Light/Medium/Rich rating, the week score and the balance checks.
// Pure, no dependencies on the data files: callers pass the tables in (nutrition spec §4, §5, §7, §11, §12).
import type {
  BalanceCheck, CompositionTable, FoodGroup, IngredientLine, NutritionFacts, NutritionNote, NutritionSettings,
  NutritionValues, PlannedDay, Recipe,
} from '../db/types'
import { normalizeUnit, type Lang } from './units'

// ---------- data shapes (what the JSON files in src/domain/nutrition-data/ hold) ----------

export interface ItemNutritionInfo {
  group: FoodGroup
  /** Grams of the edible part per unit. `piece` also answers a count without a unit. */
  units?: Partial<Record<string, number>>
  /** Cooked-weight factor of a dry staple (dry pasta 2.4). */
  cooked?: number
  /** Sold cooked as a rule (udon in packs): an amount counts as cooked weight unless the line says dried. */
  precooked?: true
  /** Grams per ml; 1 when missing. */
  density?: number
  nonFood?: true
  /** Juice or smoothie: counts towards vegetables up to JUICE_CAP_G per serving. */
  juice?: true
}

export interface NutritionTableData {
  /** Per item, per 100 g as weighed (raw or dry): kcal, fat, saturates, carbohydrate, sugars, fibre, protein, salt. Entries may be null. */
  items: Record<string, { ref?: string; v: (number | null)[] }>
}

export interface NutritionData {
  items: Record<string, ItemNutritionInfo>
  table: NutritionTableData
  /** USDA: fills items the main table lacks. */
  fallback?: NutritionTableData
}

// ---------- grams of one line (§4) ----------

type NoteKind = NutritionNote['kind']

const ML_PER_UNIT: Record<string, number> = { ml: 1, l: 1000, tsp: 5, tbsp: 15, cup: 240, dash: 1 }
/** "To taste" and optional lines without an amount are not counted (§4). */
const NOT_COUNTED = /to taste|nach geschmack|zum abschmecken|nach bedarf|optional|zum bestreuen|for serving|zum servieren/i
const SALT = /\b(salt|salz)\b/i
const COOKED = /\b(cooked|gekocht\w*|gegart\w*)\b/i
const DRIED = /\b(dried|dry|getrocknet\w*|trocken\w*)\b/i
const CAN = /\b(cans?|tins?|dosen?)\b/i
const DRAINED_WEIGHT = /abtropfgewicht|drained weight/i
/** Salt to taste, or salt without an amount: counted as this much per serving (owner's decision 21 December 2026, expert review Q11). */
export const SALT_TO_TASTE_G = 0.5
/** Juice and smoothies count towards vegetables up to one 80 g portion per serving, as 5 A Day caps juice (expert review Q5). */
export const JUICE_CAP_G = 80
const SALT_PEPPER = /\b(salt|salz|pepper|pfeffer)\b/i
const FAT_OIL = /\b(oil|butter|ghee|lard|margarine|butterschmalz|schmalz)\b|\böl\b/i
/** Assumed amount for a fat or oil without an amount: 1 tbsp (§4). */
const ASSUMED_FAT_ML = 15

const wordsOf = (line: Pick<IngredientLine, 'itemId' | 'itemText'>): string => `${(line.itemId ?? '').replace(/_/g, ' ')} ${line.itemText ?? ''}`

/** A unit named in the item text, "6 garlic cloves", "2 Knoblauchzehen": the unit of a word or of a word's end (German compounds). */
function unitInText(text: string, units: Partial<Record<string, number>>): string | undefined {
  for (const w of text.toLowerCase().split(/[^a-zäöüß]+/)) {
    for (let i = 0; i + 4 <= w.length; i++) {
      const u = normalizeUnit(w.slice(i))
      if (u && u !== 'piece' && units[u] !== undefined) return u
    }
  }
  return undefined
}
// ponytail: three sizes for every item; per-item size weights if one item is often far off.
const SIZES: [RegExp, number][] = [
  [/(?:^|[\s(])(?:baby|mini|new)(?=[\s,)]|$)/i, 0.35],
  [/(?:^|[\s(])(?:small|kleine?[rsnm]?|kl\.)(?=[\s,)]|$)/i, 0.65],
  [/(?:^|[\s(])(?:large|big|gro(?:ß|ss)e?[rsnm]?|gr\.)(?=[\s,)]|$)/i, 1.5],
]
/** The size word before the item (not in a note): "2 small onions". */
function sizeFactor(raw: string): number {
  const head = raw.split(/[,(]/)[0]
  return SIZES.find(([re]) => re.test(head))?.[1] ?? 1
}
/** A number: "200", "1,5", "1/2", "1-1/2", "1 1/2". */
const NUM = String.raw`(?:\d+[- ])?\d+\/\d+|\d+(?:[.,]\d+)?`
const MASS = String.raw`(?:kg|g|oz|ounces?|lbs?|pounds?)`
/** A weight the line states in its note, "(about 800g)", "(ca. 400 g)", "(4 to 5 pounds)", "15-ounce can". A hyphen before a fraction is not a range. */
const NOTE_WEIGHT = new RegExp(String.raw`(?:(${NUM})\s*(?:-(?!\d+\/)|–|to|bis)\s*)?(${NUM})\s*-?\s*(${MASS})\b`, 'i')
/** Per piece: "à ca. 400 g", "each 400g", "6 ounces each", and a size in front, "2 (6-ounce) boxes", "4 (6-oz) fillets". */
const PER_PIECE = new RegExp(String.raw`(?:^|\s)(?:à|je|each|per)\s*(?:(?:ca\.?|about|approx\.?|etwa)\s*)?\d|\d\s*${MASS}\b.*\b(?:each|je|pro stück)\b|^\s*(?:${NUM})\s*-\s*${MASS}\b`, 'i')
const GRAMS_PER: [RegExp, number][] = [[/^kg/i, 1000], [/^(?:oz|ounce)/i, 28.35], [/^(?:lb|pound)/i, 453.6]]
/** "6-bone pork loin rack", "4-bone rib roast": the item's edible grams per bone. */
const BONES = /\b(\d+)[- ]bone\b/i
/** "2 to 3 cups", "4-6 Hähnchenkeulen": a range at the start of the line. */
const RANGE = /^\s*(\d+(?:[.,]\d+)?)\s*(?:-|–|to|bis)\s*(\d+(?:[.,]\d+)?)/i
/** Deep-frying oil: most of it stays in the pan. */
const DEEP_FRY = /\b(?:ausbacken|frittier\w*|deep[- ]?fr(?:y|ying|ied)|for frying)\b/i
// ponytail: one absorbed share for every fried food, and below about 4 tablespoons the oil counts in full; a per-food uptake if fried dishes stay off.
const FRYING_SHARE = 0.15
const FRYING_MIN_G = 60
const num = (s: string): number => {
  const f = s.match(/^(?:(\d+)[- ])?(\d+)\/(\d+)$/)
  return f ? Number(f[1] ?? 0) + Number(f[2]) / Number(f[3]) : Number(s.replace(',', '.'))
}
/** "bone-in leg of lamb", "Kotelett mit Knochen": a weighed amount includes the bone. */
const BONE_IN = /\bbone[- ]?in\b|\bwith (?:the )?bone\b|\bmit knochen\b/i
// ponytail: one edible share for every cut; per-cut shares if bone-in roasts stay off. Piece weights are edible already.
const EDIBLE_SHARE = 0.75

/** Grams of one line, and why it was odd. No grams and no note = nothing to count. Nutrition spec §4. */
export function lineGrams(
  line: Pick<IngredientLine, 'quantity' | 'unit' | 'itemId' | 'itemText' | 'rawText' | 'note'>,
  info?: Pick<ItemNutritionInfo, 'units' | 'density'>,
): { grams?: number; note?: NoteKind } {
  const density = info?.density ?? 1
  const { quantity, unit } = line
  const noAmount = quantity === undefined && !unit
  if (noAmount && NOT_COUNTED.test(`${line.rawText} ${line.note ?? ''}`)) return { note: 'notCounted' }
  if (noAmount) {
    if (SALT_PEPPER.test(wordsOf(line))) return { note: 'notCounted' }
    if (FAT_OIL.test(wordsOf(line))) return { grams: ASSUMED_FAT_ML * density, note: 'assumed' }
    return { note: 'noWeight' }
  }
  // The parser keeps the upper end of a range (enough to shop); nutrition takes the middle.
  // "4 to 5 pounds" arrives as 2268 g: the same middle share of it.
  const range = line.rawText.match(RANGE)
  const q = range && quantity !== undefined && num(range[2]) > 0 ? (quantity * (num(range[1]) + num(range[2]))) / (2 * num(range[2])) : quantity ?? 1
  const bone = BONE_IN.test(line.rawText) ? EDIBLE_SHARE : 1
  // A weight in the note beats a guess from a count or a spoon (not a weighed or measured amount).
  const stated = unit === 'g' || unit === 'kg' || unit === 'ml' || unit === 'l' ? null : (line.note ?? '').match(NOTE_WEIGHT)
  if (stated) {
    const w = (stated[1] ? (num(stated[1]) + num(stated[2])) / 2 : num(stated[2])) * (GRAMS_PER.find(([re]) => re.test(stated[3]))?.[1] ?? 1)
    return { grams: (PER_PIECE.test(line.note ?? '') ? w * q : w) * bone }
  }
  const bones = (line.itemText ?? '').match(BONES)
  if (bones && !unit && info?.units?.bone) return { grams: q * num(bones[1]) * info.units.bone }
  const named = !unit && info?.units ? unitInText(line.itemText ?? '', info.units) : undefined
  const own = unit ? info?.units?.[unit] : info?.units?.[named ?? 'piece']
  // "4 new potatoes", "1 large sweet potato", "1 kleine Zwiebel": a size word scales the piece weight.
  if (own !== undefined && (!unit || unit === 'piece') && !named) return { grams: q * own * sizeFactor(line.rawText) }
  if (unit === 'g') return { grams: q * bone }
  if (unit === 'kg') return { grams: q * 1000 * bone }
  if (own !== undefined && unit !== 'ml' && unit !== 'l') return { grams: q * own }
  if (unit && ML_PER_UNIT[unit] !== undefined) return { grams: q * ML_PER_UNIT[unit] * density }
  if (unit === 'pinch') return { grams: q * 0.5 }
  return { note: 'noWeight' }
}

// ---------- calculation (§4) ----------

export interface Calculated {
  /** Per serving. */
  values: Required<Omit<NutritionValues, 'servingWeight'>>
  /** Cooked weight of one serving; undefined when no line had a weight. */
  servingWeight?: number
  vegetableGrams: number
  meatGrams: number
  fishGrams: number
  pulseGrams: number
  wholegrainGrams: number
  /** 0..1 */
  coverage: number
  notes: NutritionNote[]
  /** Salt to taste was counted as SALT_TO_TASTE_G per serving: the salt row says so (§4). */
  saltAssumed: boolean
}

const KEYS = ['energyKcal', 'fat', 'saturates', 'carbohydrate', 'sugars', 'fibre', 'protein', 'salt'] as const
const WATER = /^(\w+\s)?(water|wasser)$/i
const PUREE = /\bpur[eé]e\b/i
/** "lean ground beef", "extra lean", "mageres Rinderhack", Tatar. */
const LEAN_WORD = /\b(?:extra[- ]?)?lean\b|\bmager\w*|\btatar\b|\bschabefleisch\b|\btartare\b/i
/** "93/7", "90% lean": lean from 90; "80/20" and "80-85% lean" are the regular entry. */
const LEAN_SHARE = /\b(\d{2})\s*(?:%\s*lean\b|\/\s*\d{1,2}\b)/i
/** "Rinderhackfleisch (oder Tatar)": an alternative after "or" does not count. */
const ALTERNATIVE = /\b(?:or|oder)\b.*/i
function isLean(raw: string): boolean {
  const text = raw.replace(ALTERNATIVE, '')
  const share = text.match(LEAN_SHARE)
  return share ? Number(share[1]) >= 90 : LEAN_WORD.test(text)
}

export function calculateNutrition(recipe: Pick<Recipe, 'servings'>, lines: readonly IngredientLine[], data: NutritionData): Calculated | undefined {
  const servings = recipe.servings
  if (!servings || servings <= 0) return undefined
  const sum = KEYS.map(() => 0)
  const g = { vegetable: 0, juice: 0, meat: 0, fish: 0, pulse: 0, wholegrain: 0 }
  let cooked = 0
  let covered = 0
  let uncovered = 0
  const notes: NutritionNote[] = []
  let saltAssumed = false

  for (const line of lines) {
    const water = !line.itemId && WATER.test(line.itemText?.trim() ?? '')
    // A stock cube measured in ml or l is made stock, not the cube (§4).
    const stock = line.itemId === 'stock_cubes' && (line.unit === 'ml' || line.unit === 'l')
    let id = stock ? 'prepared_stock' : line.itemId
    let info = id ? data.items[id] : undefined
    if (info?.nonFood) continue
    let { grams, note } = lineGrams(line, info ?? undefined)
    // US "tomato puree" (14 ounces, a cup) is passata; the UK "tomato purée" is paste, in spoons.
    // ponytail: 200 g marks the US meaning; a per-locale link if it misfires.
    if (id === 'tomato_paste' && grams !== undefined && grams >= 200 && PUREE.test(line.rawText)) {
      id = 'passata'
      info = data.items.passata
    }
    if (note === 'notCounted' && SALT.test(wordsOf(line))) {
      // ponytail: "salt and pepper to taste" counts the salt only; pepper adds nothing worth weighing.
      id = 'salt'
      info = data.items.salt
      grams = SALT_TO_TASTE_G * servings
      note = 'assumed'
      saltAssumed = true
    }
    if (grams !== undefined && grams >= FRYING_MIN_G && DEEP_FRY.test(line.rawText) && FAT_OIL.test(wordsOf(line))) {
      grams = grams * FRYING_SHARE
      note = 'assumed'
    }
    if (note) notes.push({ lineId: line.id, kind: note === 'noWeight' && !info && !water ? 'unmatched' : note, ...(grams !== undefined ? { grams } : {}) })
    if (grams === undefined) continue
    // "4 cups cooked rice": the table is per 100 g dry, so a cooked amount counts as its dry weight.
    const said = `${line.itemText ?? ''} ${line.note ?? ''}`
    if (info?.cooked && (COOKED.test(said) || (info.precooked && !DRIED.test(said)))) grams = grams / info.cooked
    // "400g can chickpeas", "1 (15 oz.) can beans": a can's weight includes the liquid; the item's tin weight is drained (240 of 400 g).
    // ponytail: pulses only, the other tin weights are not drained shares of 400 g.
    if (info?.group === 'pulse' && info.units?.tin && line.unit !== 'tin' && CAN.test(line.rawText) && !DRAINED_WEIGHT.test(line.rawText)) grams = grams * info.units.tin / 400
    if (water) {
      covered += grams
      cooked += grams
      // Water counts as covered, has no nutrients; it only adds cooked weight.
      continue
    }
    // A lean cut has its own table entry "<id>_lean" (generated from the maps); the item, its group and units stay the same.
    // ponytail: minced beef only, the one lean cut the test sets got wrong; add a "<id>_lean" map entry for another.
    const lean = id && isLean(`${line.rawText} ${line.note ?? ''}`) ? `${id}_lean` : undefined
    const tid = lean && (data.table.items[lean] || data.fallback?.items[lean]) ? lean : id
    // Per value: the chosen table, else the fallback (USDA). CoFID gives no energy for stock cubes and dry spices, and no saturates for some items.
    const own = tid ? data.table.items[tid] : undefined
    const fb = tid ? data.fallback?.items[tid] : undefined
    const entry = own || fb ? { v: KEYS.map((_, i) => own?.v[i] ?? fb?.v[i] ?? null) } : undefined
    if (!info || !entry || entry.v[0] == null) {
      uncovered += grams
      // A weighed line without table values pulls the coverage down: say which one, so the user can fix it.
      if (!note) notes.push({ lineId: line.id, kind: 'unmatched', grams })
      continue
    }
    covered += grams
    cooked += grams * (info.cooked ?? 1)
    KEYS.forEach((_, i) => { sum[i] += (grams / 100) * (entry.v[i] ?? 0) })
    const cookedG = grams * (info.cooked ?? 1)
    switch (info.group) {
      case 'vegetable': g.vegetable += grams; break
      case 'fruit': if (info.juice) g.juice += grams; else g.vegetable += grams; break
      case 'pulse': g.vegetable += cookedG; g.pulse += cookedG; break
      case 'meat': case 'processedMeat': g.meat += grams; break
      case 'fish': case 'oilyFish': g.fish += grams; break
      case 'wholegrain': g.wholegrain += cookedG; break
    }
  }
  // ponytail: a line with no weight and no catalog item ('unmatched' note) is left out of coverage, so one missing "some herbs"
  // cannot sink a recipe; the ceiling is that a recipe made mostly of such lines still passes on its weighed rest.
  const total = covered + uncovered
  const per = (x: number) => x / servings
  return {
    values: Object.fromEntries(KEYS.map((k, i) => [k, per(sum[i])])) as Calculated['values'],
    servingWeight: cooked > 0 ? per(cooked) : undefined,
    vegetableGrams: per(g.vegetable) + Math.min(per(g.juice), JUICE_CAP_G),
    meatGrams: per(g.meat),
    fishGrams: per(g.fish),
    pulseGrams: per(g.pulse),
    wholegrainGrams: per(g.wholegrain),
    coverage: total > 0 ? covered / total : 0,
    notes,
    saltAssumed,
  }
}

/** Below this share of matched ingredient weight a recipe gets no label (§4). */
export const MIN_COVERAGE = 0.7 // owner's decision 21 December 2026 (expert review Q10); the spec started at 0.8
/** Stated and calculated energy differ by more than this: say so (§12). */
export const DIFFERS_SHARE = 0.25
/** A calculated serving above this asks to check the servings (§12): some pages give the amounts for more servings than they state. */
// ponytail: one energy limit; over 236 test recipes it flags 2 such pages and 1 real 1,577 kcal curry.
export const CHECK_SERVINGS_KCAL = 1500
const RATED = ['energyKcal', 'fat', 'saturates', 'sugars', 'salt'] as const

export type FactsResult =
  | { status: 'ok'; facts: NutritionFacts; saltAssumed: boolean }
  | { status: 'notEnoughData'; notes: NutritionNote[] }
  | { status: 'noServings' }

/** Best source per value: user > recipe-stated > calculated (§4). */
export function nutritionFacts(recipe: Pick<Recipe, 'id' | 'servings' | 'statedNutrition' | 'userNutrition'>, lines: readonly IngredientLine[], data: NutritionData): FactsResult {
  const calc = calculateNutrition(recipe, lines, data)
  if (!calc) return { status: 'noServings' }
  const user = recipe.userNutrition
  const stated = recipe.statedNutrition
  const calcOk = calc.coverage >= MIN_COVERAGE
  const pick = (k: keyof NutritionValues): number | undefined =>
    user?.[k] ?? stated?.[k] ?? (calcOk ? (k === 'servingWeight' ? calc.servingWeight : calc.values[k]) : undefined)
  const values: Partial<NutritionValues> = {}
  for (const k of [...KEYS, 'servingWeight'] as const) {
    const v = pick(k)
    if (v !== undefined) values[k] = v
  }
  if (RATED.some((k) => values[k] === undefined)) return { status: 'notEnoughData', notes: calc.notes }
  const has = (o?: Partial<NutritionValues>) => !!o && Object.values(o).some((v) => typeof v === 'number')
  const facts: NutritionFacts = {
    ...(values as NutritionValues),
    recipeId: recipe.id,
    vegetableGrams: calc.vegetableGrams,
    meatGrams: calc.meatGrams,
    fishGrams: calc.fishGrams,
    pulseGrams: calc.pulseGrams,
    wholegrainGrams: calc.wholegrainGrams,
    origin: has(user) ? 'user' : has(stated) ? 'recipe' : 'calculated',
    coverage: calc.coverage,
    assumptions: calc.notes,
  }
  if (stated?.energyKcal !== undefined && calcOk && calc.values.energyKcal > 0
    && Math.abs(stated.energyKcal - calc.values.energyKcal) / stated.energyKcal > DIFFERS_SHARE) facts.calculationDiffers = true
  if (facts.origin === 'calculated' && facts.energyKcal > CHECK_SERVINGS_KCAL) facts.checkServings = true
  return { status: 'ok', facts, saltAssumed: calc.saltAssumed }
}

// ---------- rating a recipe (§5) ----------

export type Measure = 'energy' | 'fat' | 'saturates' | 'sugars' | 'salt'
export type Level = 'low' | 'medium' | 'high'
export type NutritionLabel = 'light' | 'medium' | 'rich'

export interface Rating {
  levels: Record<Measure, Level>
  plus: { fibre: boolean; vegetables: boolean }
  score: number
  label: NutritionLabel
}

// [low up to, medium up to] per 100 g. The UK per-portion red limits are not used: on a 400-700 g dinner they made almost
// every dish red; the energy line catches big portions (owner's decision 21 December 2026, expert review Q1).
const PER_100: Record<Exclude<Measure, 'energy'>, { low: number; medium: number }> = {
  fat: { low: 3, medium: 17.5 },
  saturates: { low: 1.5, medium: 5 },
  sugars: { low: 5, medium: 22.5 },
  salt: { low: 0.3, medium: 1.5 },
}
const ENERGY_LOW = 600
const ENERGY_MEDIUM = 800
const FIBRE_PLUS_G = 9
const VEG_PLUS_G = 160

/** Levels, plus points, score and label of one serving. Undefined without a serving weight (§5). */
export function rateRecipe(values: NutritionValues, vegetableGrams = 0): Rating | undefined {
  const w = values.servingWeight
  if (!w || w <= 0) return undefined
  const levels = {
    energy: values.energyKcal <= ENERGY_LOW ? 'low' : values.energyKcal <= ENERGY_MEDIUM ? 'medium' : 'high',
  } as Record<Measure, Level>
  for (const m of ['fat', 'saturates', 'sugars', 'salt'] as const) {
    const t = PER_100[m]
    const per100 = (values[m] / w) * 100
    levels[m] = per100 > t.medium ? 'high' : per100 > t.low ? 'medium' : 'low'
  }
  const all = Object.values(levels)
  const amber = all.filter((l) => l === 'medium').length
  const red = all.filter((l) => l === 'high').length
  const plus = { fibre: (values.fibre ?? 0) >= FIBRE_PLUS_G, vegetables: vegetableGrams >= VEG_PLUS_G }
  const score = Math.max(0, Math.min(10, 10 - amber - 2 * red + Number(plus.fibre) + Number(plus.vegetables)))
  const label: NutritionLabel = score >= 8 && red === 0 ? 'light' : score <= 4 ? 'rich' : 'medium'
  return { levels, plus, score, label }
}

// ---------- the week (§7) ----------

/** A planned dinner: a day with a recipe or a leftover that was not skipped. A leftover day counts once, with its recipe. */
const plannedDinners = (days: readonly PlannedDay[], recipeIdOf: (d: PlannedDay) => string | undefined): string[] =>
  days.filter((d) => d.status !== 'skipped').map(recipeIdOf).filter((id): id is string => !!id)

const MIN_LABELLED_DINNERS = 3

export function weekNutrition(a: {
  days: readonly PlannedDay[]
  recipeIdOf: (d: PlannedDay) => string | undefined
  ratingOf: (recipeId: string) => Rating | undefined
}): { score?: number; label?: NutritionLabel; split: Record<NutritionLabel, number>; labelled: number } {
  const ratings = plannedDinners(a.days, a.recipeIdOf).map(a.ratingOf).filter((r): r is Rating => !!r)
  const split = { light: 0, medium: 0, rich: 0 }
  for (const r of ratings) split[r.label]++
  if (ratings.length < MIN_LABELLED_DINNERS) return { split, labelled: ratings.length }
  const score = Math.round((ratings.reduce((s, r) => s + r.score, 0) / ratings.length) * 10) / 10
  return { score, label: score >= 8 ? 'light' : score >= 5 ? 'medium' : 'rich', split, labelled: ratings.length }
}

// ponytail: these three are ours, not from a guide (spec §7 table); a dietitian reviews them before release.
/** A fish dinner has at least this much fish per serving (UK/DGE say "a portion"; 50 g is ours). */
export const FISH_DINNER_G = 50
/** A dinner "built on" pulses has at least this much cooked pulse per serving (80 g is one UK portion). */
export const PULSE_DINNER_G = 80
/** A wholegrain dinner has at least this much cooked wholegrain per serving. */
export const WHOLEGRAIN_DINNER_G = 50
const VEG_AVERAGE_G = 160
const MEAT_WEEK_MAX_G = 300
const WHOLEGRAIN_DINNERS = 2
const VARIETY_MIN = 4
const VARIETY_MAX_REPEAT = 2

export function balanceChecks(a: {
  days: readonly PlannedDay[]
  recipeIdOf: (d: PlannedDay) => string | undefined
  factsOf: (recipeId: string) => NutritionFacts | undefined
  recipeOf: (recipeId: string) => Pick<Recipe, 'tags'> | undefined
  checksOff: readonly BalanceCheck[]
}): { check: BalanceCheck; met: boolean }[] {
  const ids = plannedDinners(a.days, a.recipeIdOf)
  const facts = ids.map(a.factsOf).filter((f): f is NutritionFacts => !!f)
  const count = (pred: (f: NutritionFacts) => boolean) => facts.filter(pred).length
  const mains: Record<string, number> = {}
  for (const id of ids) {
    const m = a.recipeOf(id)?.tags?.mainIngredient?.trim().toLowerCase()
    if (m) mains[m] = (mains[m] ?? 0) + 1
  }
  const met: Record<BalanceCheck, boolean> = {
    vegetables: facts.length > 0 && facts.reduce((s, f) => s + f.vegetableGrams, 0) / facts.length >= VEG_AVERAGE_G,
    fish: count((f) => f.fishGrams >= FISH_DINNER_G) >= 1,
    pulses: count((f) => f.pulseGrams >= PULSE_DINNER_G) >= 1,
    meat: facts.reduce((s, f) => s + f.meatGrams, 0) <= MEAT_WEEK_MAX_G,
    wholegrain: count((f) => f.wholegrainGrams >= WHOLEGRAIN_DINNER_G) >= WHOLEGRAIN_DINNERS,
    variety: Object.keys(mains).length >= VARIETY_MIN && Object.values(mains).every((n) => n <= VARIETY_MAX_REPEAT),
  }
  return (Object.keys(met) as BalanceCheck[]).filter((c) => !a.checksOff.includes(c)).map((check) => ({ check, met: met[check] }))
}

// ---------- display (§4, §6) ----------

export const roundEnergy = (kcal: number): number => Math.round(kcal / 10) * 10
export const roundGrams = (g: number): number => Math.round(g)
export const roundSalt = (g: number): number => Math.round(g * 10) / 10

/** Adult reference intake (§6). */
export const REFERENCE_INTAKE = { energyKcal: 2000, fat: 70, saturates: 20, sugars: 90, salt: 6 } as const

/** Share of the reference intake, whole percent. */
export const percentOfRI = (measure: keyof typeof REFERENCE_INTAKE, amount: number): number =>
  Math.round((amount / REFERENCE_INTAKE[measure]) * 100)

/** Unset follows the language: de -> BLS, else CoFID (§11). */
export const tableFor = (settings: Pick<NutritionSettings, 'table'>, lang: Lang): CompositionTable =>
  settings.table ?? (lang === 'de' ? 'bls' : 'cofid')
