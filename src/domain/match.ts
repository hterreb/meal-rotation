// Deterministic ingredient -> catalog item matcher (spec §7). The free first pass; an AI pass handles leftovers.
// Precision before coverage: a wrong link can hide an item the user needs to buy, so only a
// whole-phrase match against a name or synonym counts. "coconut milk" never falls back to "milk".

import { CATALOG } from './catalog'
import { normalizeUnit } from './units'

/**
 * Minimum confidence for an itemId. Scores: 1.0 whole phrase equals a name or synonym,
 * 0.9 equal after dropping filler words ("fresh", "extra virgin", "frisch"), 0.5 a catalog term
 * appears inside a longer phrase (never linked). 0.8 admits only the first two tiers.
 */
export const MATCH_THRESHOLD = 0.8

export interface MatchResult {
  /** Set only when confidence >= MATCH_THRESHOLD. */
  itemId?: string
  confidence: number
}

const EXACT = 1
const CLEANED = 0.9
const PARTIAL = 0.5

/** Lower case, umlauts and ß to ASCII, other diacritics dropped, tokens split on non-alphanumerics. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

const IRREGULAR_PLURALS: Record<string, string> = { leaves: 'leaf', loaves: 'loaf', halves: 'half' }

/** Light EN + DE plural stemmer. Applied to both catalog and input, so it only has to be consistent. */
export function stem(token: string): string {
  const irregular = IRREGULAR_PLURALS[token]
  if (irregular) return irregular
  // German umlaut plurals: "Äpfel" -> "aepfel" and "Apfel" must meet ("Entenbrüste" / "Entenbrust").
  let t = token.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
  if (t.length > 3) {
    if (/(ches|shes|sses|xes|oes)$/.test(t)) t = t.slice(0, -2)
    else if (/[^suiy]s$/.test(t)) t = t.slice(0, -1)
  }
  if (t.length > 4) {
    if (t.endsWith('y')) t = t.slice(0, -1) + 'i'
    else if (t.endsWith('en')) t = t.slice(0, -2)
    else if (t.endsWith('n') || t.endsWith('e')) t = t.slice(0, -1)
  }
  return t
}

const FILLER_WORDS = new Set([
  'fresh', 'extra', 'virgin', 'vergine', 'native', 'natives', 'nativ', 'organic', 'bio', 'large', 'small', 'medium', 'big',
  'ripe', 'finely', 'roughly', 'coarsely', 'chopped', 'diced', 'sliced', 'peeled', 'grated', 'of', 'the', 'some',
  'von', 'vom', 'etwas', 'gehackt', 'gehackte', 'gehackter', 'gehacktes', 'gewuerfelt', 'gewuerfelte', 'geschaelt', 'geschaelte',
  'geschnitten', 'geschnittene', 'geraspelt', 'geraspelte', 'gerieben', 'geriebene', 'geriebener', 'geriebenes',
  'a', 'an', 'ein', 'eine', 'einen', 'einem', 'einer', 'abgeriebene', 'abgeriebener', 'abgeriebenes',
  'boneless', 'skinless', 'lean', 'ready', 'rolled', 'vorwiegend', 'type', 'typ',
  // Prep and container words left in the item when no comma splits them off: "artichokes halved", "beans drained and rinsed".
  'halved', 'quartered', 'thinly', 'thickly', 'drained', 'rinsed', 'trimmed', 'and',
  'ganze', 'ganzen', 'ganzes', 'halbiert', 'halbierte', 'abgetropft', 'abgetropfte',
  // Counting and packaging words the unit parser does not know: "1 bunch fresh coriander", "1 Kopf Salat".
  'bunch', 'head', 'sheet', 'pack', 'packet', 'package', 'glass', 'stalk', 'piece', 'inch', 'thumb', 'bag', 'splash', 'handful', 'rasher', 'rashers',
  'bund', 'kopf', 'kpf', 'knolle', 'topf', 'daumen', 'staengel', 'rolle', 'packung', 'paeckchen', 'wuerfel', 'becher', 'stueck', 'scheibe', 'scheiben', 'prise',
  'nest', 'nests', 'punnet', 'pck', 'x', 'g', 'kg', 'ml', 'oz', 'lb', 'box', 'boxes', 'fully',
  // Words that only describe the form or a variety (corpus of 276 pages, 29 December 2026): "crumbled feta cheese",
  // "reduced sodium chicken broth", "old-fashioned rolled oats", "floury potatoes". Not "cooked" or "shredded":
  // "shredded cooked chicken" would become "chicken", the whole bird with skin; the AI picks the breast.
  'crumbled', 'cubed', 'seedless', 'deveined', 'unbleached', 'bleached', 'reduced', 'low', 'sodium',
  'old', 'fashioned', 'sharp', 'floury', 'waxy', 'russet', 'tiny', 'fingerling', 'gemischte', 'fest', 'kochende',
])
const FILLER_PATTERN = /^(frisch|reif|gross|klein|mittelgross|bio|festkochend|mehligkochend|tiefgekuehlt)(e|er|es|en|em)?$/

export function isFiller(token: string): boolean {
  return FILLER_WORDS.has(token) || FILLER_PATTERN.test(token) || /^\d+$/.test(token)
}

/** A phrase after these words only says what the item is for ("Butter zum Braten", "Zucker nach Belieben"). */
const PURPOSE_WORDS = new Set(['zum', 'zur', 'zu', 'fuer', 'nach', 'for'])
/** "Saft von 1 Zitrone", "zest of 1 lime": the fruit is what the user buys, so the line links to the fruit. */
const FRUIT_PART_WORDS = new Set(['juice', 'saft', 'zest', 'schale', 'peel', 'rind'])

function normalise(tokens: string[]): string[] {
  let t = tokens
  const cut = t.findIndex((w, i) => i > 0 && PURPOSE_WORDS.has(w))
  if (cut > 0) t = t.slice(0, cut)
  const first = t[0] === 'abgeriebene' ? 1 : 0
  if (t.length >= first + 3 && FRUIT_PART_WORDS.has(t[first])) {
    // "juice of 1 lemon", "Saft von 1 Zitrone", "Schale einer Zitrone"
    const rest = t.slice(first + 1)
    const afterOf = rest[0] === 'of' || rest[0] === 'von' ? rest.slice(1) : rest
    if (afterOf.length >= 2 && /^(\d+|an?|ein(e|er|em|en)?)$/.test(afterOf[0])) t = afterOf.slice(1)
  }
  return t
}

const key = (tokens: string[]): string => tokens.map(stem).join(' ')

/** stemmed phrase -> item id. The first item to claim a phrase keeps it. */
const INDEX = new Map<string, string>()
/** Phrases claimed by more than one item; must stay empty (checked in tests). */
export const INDEX_COLLISIONS: string[] = []

for (const item of CATALOG) {
  for (const phrase of [item.name.en, item.name.de, ...item.synonyms]) {
    const k = key(tokenize(phrase))
    if (!k) continue
    const owner = INDEX.get(k)
    if (owner === undefined) INDEX.set(k, item.id)
    else if (owner !== item.id) INDEX_COLLISIONS.push(`${k}: ${owner} / ${item.id}`)
  }
}

const INDEX_TOKEN_LISTS = [...INDEX.keys()].map((k) => k.split(' '))

function containsRun(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length >= haystack.length) return false
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((t, j) => haystack[i + j] === t)) return true
  }
  return false
}

/** Whole-phrase lookup: exact, then with filler words dropped. */
function lookup(tokens: string[]): MatchResult | undefined {
  const exact = INDEX.get(key(tokens))
  if (exact) return { itemId: exact, confidence: EXACT }
  const core = tokens.filter((t) => !isFiller(t))
  if (core.length > 0) {
    const cleaned = INDEX.get(key(core))
    if (cleaned) return { itemId: cleaned, confidence: CLEANED }
    // "parmesan cheese", "shredded mozzarella cheese": a cheese named with the word cheese.
    const cheese = core.length > 1 && /^(cheese|kaese)$/.test(core[core.length - 1]) ? INDEX.get(key(core.slice(0, -1))) : undefined
    if (cheese && AISLE_OF.get(cheese) === 'dairy_eggs') return { itemId: cheese, confidence: CLEANED }
  }
  return undefined
}

/** Matches the item part of an ingredient line ("olive oil", "Frühlingszwiebeln") to the catalog. */
function matchText(itemText: string): MatchResult {
  // A note after a comma or in parentheses never decides the item on its own, but it may complete a
  // name ("Koriander, gemahlen", "Thymian, getrocknet"). So try head + note first, then the head alone.
  const text = itemText ?? ''
  const head = normalise(tokenize(text.split(/[,(]/)[0]))
  if (head.length === 0) return { confidence: 0 }
  const full = normalise(tokenize(text))
  const whole = full.length > head.length ? lookup(full) : undefined
  if (whole) return whole
  const direct = lookup(head)
  if (direct) return direct
  // "pork mince / ground pork", "Schmand oder Crème fraîche": the first alternative that matches.
  // A one-word alternative shares the last one's noun: "chicken or turkey breasts" is chicken breasts first.
  const alts = text.split(/[,(]/)[0].split(/\s*\/\s*|\s+(?:or|oder)\s+/i).map(tokenize)
  const words = alts.flat()
  // ponytail: a multi-word alternative means the last word is a shared noun ("chicken or vegetable broth/stock" is chicken stock)
  const shared = words.length > alts.length
  if (alts.length > 1) for (const alt of alts) {
    const hit = (alt.length === 1 && shared && lookup(normalise([...alt, words[words.length - 1]]))) || lookup(normalise(alt))
    if (hit) return hit
  }

  const tokens = head
  const core = tokens.filter((t) => !isFiller(t))
  const stemmed = (core.length ? core : tokens).map(stem)
  if (INDEX_TOKEN_LISTS.some((k) => containsRun(stemmed, k))) return { confidence: PARTIAL }
  return { confidence: 0 }
}

/** Context a parsed line carries besides its item text: the unit and the note ("2 Dosen", "canned"). */
export interface MatchContext {
  unit?: string
  note?: string
}

const CANNED_UNITS = new Set(['tin', 'jar'])
const CANNED_WORDS = /\b(canned|tinned|jarred|pickled|passiert\w*|dose|dosen|glas|glaeser|gläser|konserve\w*|eingelegt\w*|tin|tins|can|cans|jar|jars)\b|aus der dose|aus dem glas/i
/** Fresh item -> its canned or jarred form. A fresh item without an entry stays unmatched in a can. */
const CANNED_FORM: Record<string, string> = {
  tomato: 'canned_tomatoes', cherry_tomato: 'canned_tomatoes', cucumber: 'gherkins',
  mackerel: 'tinned_mackerel', peach: 'tinned_fruit', apricot: 'tinned_fruit', pear: 'tinned_fruit', pineapple: 'tinned_fruit', mandarin: 'tinned_fruit',
  red_cabbage: 'jarred_red_cabbage', beetroot: 'pickled_beetroot', artichoke: 'artichoke_hearts',
}
const FRESH_AISLES = new Set(['produce', 'meat_fish'])
const CONTAINER_ADJ = /\b(?:canned|tinned|jarred)(?:\s+(?:or|and)\s+(?:canned|tinned|jarred))?\b/gi
const AISLE_OF = new Map(CATALOG.map((c) => [c.id, c.aisle]))

const SPICE_UNITS = new Set(['tsp', 'tbsp', 'pinch'])
/** "1 TL frischer Koriander, gehackt" is the herb. */
const FRESH_HERB = /^(fresh|frisch\w*|chopped|gehackt\w*)$/
/** A spoon or pinch word still in the item text: "Prise Paprika", "pinch of paprika". */
const SPICE_WORDS = new Set(['tsp', 'tbsp', 'tl', 'el', 'pinch', 'prise'])

/** By the spoon or pinch it is the spice: "1 tsp paprika" is the powder, "1 TL Koriander" ground coriander (not by the tablespoon: "2 tbsp coriander" is chopped leaves). */
const SPOON_SPICE: Record<string, { id: string; units: ReadonlySet<string> }> = {
  paprika: { id: 'paprika_powder', units: SPICE_UNITS },
  coriander: { id: 'ground_coriander', units: new Set(['tsp', 'pinch']) },
  koriander: { id: 'ground_coriander', units: new Set(['tsp', 'pinch']) },
}
function spoonSpice(text: string, unit: string | undefined): string | undefined {
  const words = tokenize(text.split(/[,(]/)[0])
  const spice = SPOON_SPICE[words.filter((w) => !SPICE_WORDS.has(w) && !isFiller(w)).join(' ')]
  if (!spice || words.some((w) => FRESH_HERB.test(w))) return undefined
  const byWord = words.some((w) => SPICE_WORDS.has(w) && (spice.units === SPICE_UNITS || normalizeUnit(w) !== 'tbsp'))
  return spice.units.has(normalizeUnit(unit) ?? '') || byWord ? spice.id : undefined
}

const leadingContainer = (text: string) => text.match(/^\s*(?:tins?|cans?|dosen?|jars?|gl(?:as|aeser|äser))\s+(.+)$/i)

/** A tin or jar line: by its unit, its note or its text. */
export function isCanned(itemText: string, context?: MatchContext): boolean {
  const text = itemText ?? ''
  return (
    CANNED_UNITS.has(normalizeUnit(context?.unit) ?? '') ||
    CANNED_WORDS.test(context?.note ?? '') ||
    CANNED_WORDS.test(text) ||
    !!leadingContainer(text)
  )
}

/**
 * Matches the item part of an ingredient line to the catalog. `context` (unit and note from
 * parseIngredientLine) stops a canned or jarred form from linking to the fresh item: "1 Dose Tomaten"
 * is canned tomatoes, "1 can mushrooms" has no catalog item and stays unmatched.
 */
export function matchIngredient(itemText: string, context?: MatchContext): MatchResult {
  // A typed line may still lead with the container: "Dose Tomaten", "tin tomatoes".
  const lead = leadingContainer(itemText ?? '')
  const text = lead ? lead[1] : itemText ?? ''
  const spice = spoonSpice(text, context?.unit)
  if (spice) return { itemId: spice, confidence: CLEANED }
  // "canned or jarred artichokes": without the container words, then the canned form below.
  let r = matchText(text)
  const bare = text.replace(CONTAINER_ADJ, ' ')
  if (!r.itemId && bare !== text) r = matchText(bare)
  if (!r.itemId || !FRESH_AISLES.has(AISLE_OF.get(r.itemId) ?? '')) return r
  if (!isCanned(itemText, context)) return r
  const form = CANNED_FORM[r.itemId]
  return form ? { itemId: form, confidence: r.confidence } : { confidence: PARTIAL }
}
