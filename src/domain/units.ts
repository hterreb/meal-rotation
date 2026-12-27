// Unit normalisation, amount addition and formatting (EN + DE). Pure, no dependencies.
// Rule (spec §6): quantities add when units are compatible (200 g + 300 g = 500 g,
// 500 ml + 1 l = 1.5 l) and stay side by side when not (1 tin + 400 g).

export type Lang = 'en' | 'de'

export interface Amount {
  quantity?: number
  unit?: string
}

/** Canonical unit ids. `piece` and "no unit" both mean a plain count. */
export type UnitId =
  | 'g' | 'kg' | 'ml' | 'l' | 'tsp' | 'tbsp' | 'cup' | 'pinch' | 'tin' | 'clove' | 'piece'
  | 'bunch' | 'jar' | 'pack' | 'slice' | 'sprig' | 'handful' | 'stick' | 'dash'

interface Alias {
  unit: UnitId
  /** Multiplier applied to the quantity when the alias is not the canonical unit (dl -> ml). */
  mult: number
}

const ALIASES: Record<string, Alias> = {}

function alias(unit: UnitId, keys: string, mult = 1): void {
  for (const k of keys.split(' ')) ALIASES[k] = { unit, mult }
}

alias('g', 'g gr gramm gram grams grammes')
alias('kg', 'kg kilo kilogramm kilogram kilograms')
alias('ml', 'ml milliliter milliliters millilitre millilitres')
alias('l', 'l liter liters litre litres ltr')
alias('ml', 'cl centiliter centilitre', 10)
alias('ml', 'dl deciliter deciliters decilitre decilitres', 100)
alias('g', 'oz ounce ounces', 28.35)
alias('ml', 'floz', 30)
alias('g', 'lb lbs pound pounds pfund', 453.6)
alias('tsp', 'tsp tsps teaspoon teaspoons tl teeloeffel')
alias('tbsp', 'tbsp tbsps tbs tablespoon tablespoons el essloeffel')
alias('cup', 'cup cups tasse tassen')
alias('pinch', 'pinch pinches prise prisen msp messerspitze messerspitzen')
alias('tin', 'tin tins can cans dose dosen')
alias('clove', 'clove cloves zehe zehen')
alias('piece', 'piece pieces pc pcs stueck stk st unit units')
alias('bunch', 'bunch bunches bund buende')
alias('jar', 'jar jars glas glaeser')
alias('pack', 'pack packs package packages packet packets packung packungen paeckchen pck pckg pkg pkt')
alias('slice', 'slice slices scheibe scheiben')
alias('sprig', 'sprig sprigs zweig zweige')
alias('handful', 'handful handfuls handvoll')
alias('stick', 'stick sticks stange stangen')
alias('dash', 'dash dashes schuss')

function foldKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/\./g, '')
    .trim()
    .replace(/^fl(?:uid)?\s*(?:oz|ounces?)$/, 'floz')
}

/** Canonical unit for a raw unit word, or undefined when the word is not a known unit. */
export function normalizeUnit(raw: string | undefined): UnitId | undefined {
  if (!raw) return undefined
  return ALIASES[foldKey(raw)]?.unit
}

/**
 * Normalises a quantity with a raw unit word: "2 dl" -> 200 ml, "2 EL" -> 2 tbsp.
 * An unknown unit word returns undefined so callers keep it in the item text.
 */
export function normalizeAmount(quantity: number | undefined, rawUnit: string): Amount | undefined {
  const a = ALIASES[foldKey(rawUnit)]
  if (!a) return undefined
  if (quantity === undefined) return { unit: a.unit }
  const q = quantity * a.mult
  return { quantity: a.mult === 1 ? q : round(q, q >= 10 ? 0 : 1), unit: a.unit }
}

function round(n: number, digits = 3): number {
  const f = 10 ** digits
  return Math.round((n + Number.EPSILON) * f) / f
}

interface Family {
  key: string
  /** Factor to the family base (g or ml); 1 for count-like families. */
  factor: number
}

function familyOf(unit: string | undefined): Family {
  switch (unit) {
    case 'g': return { key: 'mass', factor: 1 }
    case 'kg': return { key: 'mass', factor: 1000 }
    case 'ml': return { key: 'volume', factor: 1 }
    case 'l': return { key: 'volume', factor: 1000 }
    case undefined:
    case 'piece': return { key: 'count', factor: 1 }
    default: return { key: unit, factor: 1 }
  }
}

/** True when two units can be added into one amount. */
export function unitsCompatible(a: string | undefined, b: string | undefined): boolean {
  return familyOf(a).key === familyOf(b).key
}

/** g/kg and ml/l display in the readable unit: 1500 g -> 1.5 kg, 0.5 l -> 500 ml. */
function tidy(key: string, base: number, unit: string | undefined): Amount {
  if (key === 'mass') return base >= 1000 ? { quantity: round(base / 1000), unit: 'kg' } : { quantity: round(base), unit: 'g' }
  if (key === 'volume') return base >= 1000 ? { quantity: round(base / 1000), unit: 'l' } : { quantity: round(base), unit: 'ml' }
  return { quantity: round(base), unit }
}

/**
 * Merges amounts: compatible units add, incompatible ones stay side by side in order of first
 * appearance. Amounts without a quantity add nothing; if no amount has a quantity the result is
 * one empty amount (the item is needed, the quantity is unknown).
 */
export function mergeAmounts(amounts: readonly Amount[]): Amount[] {
  const buckets = new Map<string, { base: number; unit: string | undefined }>()
  for (const a of amounts) {
    if (a.quantity === undefined || !Number.isFinite(a.quantity)) continue
    const fam = familyOf(a.unit)
    const b = buckets.get(fam.key)
    if (b) {
      b.base += a.quantity * fam.factor
      if (b.unit === undefined) b.unit = a.unit
    } else {
      buckets.set(fam.key, { base: a.quantity * fam.factor, unit: a.unit })
    }
  }
  if (buckets.size === 0) return amounts.length ? [{}] : []
  return [...buckets].map(([key, b]) => tidy(key, b.base, b.unit))
}

/** True when `after` asks for more than `before` covers: a larger quantity, or a quantity in a unit that was not there. */
export function amountsGrew(before: readonly Amount[], after: readonly Amount[]): boolean {
  const base = (a: Amount) => (a.quantity ?? 0) * familyOf(a.unit).factor
  const had = mergeAmounts(before)
  return mergeAmounts(after).some(
    (a) => a.quantity !== undefined && !had.some((b) => b.quantity !== undefined && unitsCompatible(a.unit, b.unit) && base(b) >= base(a) - 1e-9),
  )
}

/** Adds two amounts; undefined when the units are incompatible or a quantity is missing. */
export function addAmounts(a: Amount, b: Amount): Amount | undefined {
  if (a.quantity === undefined || b.quantity === undefined) return undefined
  if (!unitsCompatible(a.unit, b.unit)) return undefined
  return mergeAmounts([a, b])[0]
}

const LABELS: Record<Lang, Record<UnitId, [string, string]>> = {
  en: {
    g: ['g', 'g'], kg: ['kg', 'kg'], ml: ['ml', 'ml'], l: ['l', 'l'],
    tsp: ['tsp', 'tsp'], tbsp: ['tbsp', 'tbsp'], cup: ['cup', 'cups'], pinch: ['pinch', 'pinches'],
    tin: ['tin', 'tins'], clove: ['clove', 'cloves'], piece: ['', ''], bunch: ['bunch', 'bunches'],
    jar: ['jar', 'jars'], pack: ['pack', 'packs'], slice: ['slice', 'slices'], sprig: ['sprig', 'sprigs'],
    handful: ['handful', 'handfuls'], stick: ['stick', 'sticks'], dash: ['dash', 'dashes'],
  },
  de: {
    g: ['g', 'g'], kg: ['kg', 'kg'], ml: ['ml', 'ml'], l: ['l', 'l'],
    tsp: ['TL', 'TL'], tbsp: ['EL', 'EL'], cup: ['Tasse', 'Tassen'], pinch: ['Prise', 'Prisen'],
    tin: ['Dose', 'Dosen'], clove: ['Zehe', 'Zehen'], piece: ['', ''], bunch: ['Bund', 'Bund'],
    jar: ['Glas', 'Gläser'], pack: ['Packung', 'Packungen'], slice: ['Scheibe', 'Scheiben'], sprig: ['Zweig', 'Zweige'],
    handful: ['Handvoll', 'Handvoll'], stick: ['Stange', 'Stangen'], dash: ['Schuss', 'Schuss'],
  },
}

/** Unit label in the list language, plural by quantity. Unknown units pass through. */
export function unitLabel(unit: string | undefined, lang: Lang, quantity?: number): string {
  if (!unit) return ''
  const l = LABELS[lang][unit as UnitId]
  if (!l) return unit
  return quantity === undefined || quantity === 1 ? l[0] : l[1]
}

/** 1.5 -> "1.5" (en) or "1,5" (de); at most two decimals, no trailing zeros. */
export function formatQuantity(quantity: number, lang: Lang): string {
  const s = String(round(quantity, 2))
  return lang === 'de' ? s.replace('.', ',') : s
}

/** "500 g", "1,5 l", "2 EL", "3" for a plain count, "" when there is no quantity. */
export function formatAmount(amount: Amount, lang: Lang): string {
  if (amount.quantity === undefined) return ''
  const label = unitLabel(amount.unit, lang, amount.quantity)
  const q = formatQuantity(amount.quantity, lang)
  return label ? `${q} ${label}` : q
}
