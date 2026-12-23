// Ingredient line parsing (spec §5): "2 tbsp olive oil, extra virgin" -> 2 · tbsp · olive oil · extra virgin.
// Never throws, never drops text: a line that cannot be split comes back as the raw text in `item`.

import { normalizeAmount } from './units'

export interface ParsedIngredient {
  quantity?: number
  /** Canonical unit id from units.ts. */
  unit?: string
  item: string
  note?: string
}

const FRACTIONS: Record<string, number> = {
  '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875, '⅕': 0.2,
}
const FRAC = '[½¼¾⅓⅔⅛⅜⅝⅞⅕]'
const NUM = `(?:\\d+\\s*${FRAC}|\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?|${FRAC})`
const RANGE_SEP = '(?:\\s*[-–—]\\s*|\\s+(?:to|bis)\\s+)'
const RANGE_RE = new RegExp(`^(${NUM})${RANGE_SEP}(${NUM})(?![\\d/])`, 'i')
const NUM_RE = new RegExp(`^(${NUM})(?![\\d/])`)
const PACK = 'tins?|cans?|dosen|dose|jars?|gl[aä]ser|glas|packs?|packungen|packung|packets?|packages?|bottles?|flaschen|flasche'
const MEASURED = new Set(['g', 'kg', 'ml', 'l'])

function round(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000
}

/** "For the sauce:" -> "For the sauce". A short line that ends with a colon and has no digit is a section heading, not an ingredient. */
export function ingredientHeading(raw: string): string | undefined {
  const t = raw.trim()
  if (t.length < 2 || t.length > 40 || !t.endsWith(':') || /\d/.test(t)) return undefined
  const text = t.slice(0, -1).trim()
  return text && !text.includes(':') ? text : undefined
}

/** Parses "2", "1,5", "1/2", "½", "1 ½", "1 1/2". NaN when the text is not a number. */
function parseNumber(s: string): number {
  const t = s.trim()
  const frac = t.match(new RegExp(`^(?:(\\d+)\\s*)?(${FRAC})$`))
  if (frac) return (frac[1] ? Number(frac[1]) : 0) + FRACTIONS[frac[2]]
  const mixed = t.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/)
  if (mixed) {
    const d = Number(mixed[3])
    return d === 0 ? NaN : (mixed[1] ? Number(mixed[1]) : 0) + Number(mixed[2]) / d
  }
  return Number(t.replace(',', '.'))
}

function cleanSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

/** Splits the item text from notes: parentheses and everything after the first comma. */
function splitNotes(text: string, notes: string[]): string {
  let rest = text.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    if (inner.trim()) notes.push(inner.trim())
    return ' '
  })
  const comma = rest.indexOf(',')
  if (comma >= 0) {
    const tail = rest.slice(comma + 1).trim()
    if (tail) notes.push(tail)
    rest = rest.slice(0, comma)
  }
  return cleanSpaces(rest).replace(/^[-–—:•*]+\s*/, '').replace(/[:;]+$/, '').trim()
}

function build(item: string, notes: string[], quantity?: number, unit?: string): ParsedIngredient {
  const out: ParsedIngredient = { item }
  if (quantity !== undefined) out.quantity = quantity
  if (unit) out.unit = unit
  if (notes.length) out.note = notes.join(', ')
  return out
}

export function parseIngredientLine(text: string): ParsedIngredient {
  const raw = (text ?? '').toString()
  try {
    return parse(raw)
  } catch {
    return { item: raw.trim() }
  }
}

function parse(raw: string): ParsedIngredient {
  let s = cleanSpaces(raw).replace(/^[-–—•*·]\s+/, '')
  const fallback = { item: cleanSpaces(raw) }
  if (!s) return fallback

  s = s.replace(/^(?:ca\.?|circa|approx\.?|about|etwa|ungefähr)\s+/i, '')

  const notes: string[] = []
  let quantity: number | undefined
  let rest = s

  const range = s.match(RANGE_RE)
  if (range) {
    const lo = parseNumber(range[1])
    const hi = parseNumber(range[2])
    if (!Number.isNaN(lo) && !Number.isNaN(hi)) {
      quantity = round(Math.max(lo, hi))
      notes.push(cleanSpaces(range[0]))
      rest = s.slice(range[0].length)
    }
  }
  if (quantity === undefined) {
    const num = s.match(NUM_RE)
    if (num) {
      const n = parseNumber(num[1])
      if (!Number.isNaN(n)) {
        quantity = round(n)
        rest = s.slice(num[0].length)
      }
    }
  }
  if (quantity === undefined) {
    // "a pinch of salt", "eine Prise Salz": an article before a known unit means 1.
    const art = s.match(/^(?:an?|ein|eine|einen)\s+([A-Za-zÄÖÜäöüß]+)\.?(?=\s|$)/i)
    if (art && normalizeAmount(1, art[1])) {
      quantity = 1
      rest = s.slice(art[0].length - art[1].length - (art[0].endsWith('.') ? 1 : 0))
    }
  }

  let unit: string | undefined
  // Multipack "2 x 400 g tins chopped tomatoes": 2 packs of 400 g = 800 g; the pack count goes into the note.
  const multi = quantity !== undefined && !range ? rest.match(new RegExp(`^\\s*[x×]\\s*(${NUM})\\s*([A-Za-zÄÖÜäöüß]+)\\.?(?=\\s|$)`)) : null
  if (multi) {
    const each = parseNumber(multi[1])
    const norm = Number.isNaN(each) ? undefined : normalizeAmount(each * (quantity as number), multi[2])
    if (norm) {
      const packs = quantity as number
      quantity = norm.quantity
      unit = norm.unit
      rest = rest.slice(multi[0].length)
      const pack = rest.match(/^\s*(tins?|cans?|dosen|dose|jars?|gl[aä]ser|glas|packs?|packungen|packung|packets?|packages?|bottles?|flaschen|flasche)(?=\s|$)/i)
      notes.push(pack ? `${packs} ${pack[1]}` : `${packs} x`)
      if (pack) rest = rest.slice(pack[0].length)
    }
  }
  // Sized containers "1 (15 oz.) can", "3 15oz. cans", "2 14-ounce cans beans": count x size, the count goes into the note.
  const sized = quantity !== undefined && !unit && !range
    ? rest.match(new RegExp(`^\\s*\\(?\\s*(${NUM})\\s*-?\\s*([A-Za-z]+)\\.?\\s*\\)?\\s*(${PACK})(?=\\s|$)`, 'i'))
    : null
  if (sized) {
    const each = parseNumber(sized[1] ?? '')
    const norm = Number.isNaN(each) ? undefined : normalizeAmount(each * (quantity as number), sized[2] ?? '')
    if (norm?.unit && MEASURED.has(norm.unit)) {
      notes.push(`${quantity} ${sized[3]}`)
      quantity = norm.quantity
      unit = norm.unit
      rest = rest.slice(sized[0].length)
    }
  }
  if (quantity !== undefined && !unit) {
    const u = rest.match(/^\s*([A-Za-zÄÖÜäöüß]+)\.?(?=[\s,(/]|$)/)
    const norm = u ? normalizeAmount(quantity, u[1]) : undefined
    if (u && norm) {
      quantity = norm.quantity
      unit = norm.unit
      rest = rest.slice(u[0].length)
    }
    rest = rest.replace(/^\s*(?:of|von|vom)\s+/i, '')
  }
  // Metric and imperial together, "400g/14oz can", "150 - 180 g/ 5 - 6 oz": the second amount goes into the note.
  if (unit) {
    const alt = rest.match(new RegExp(`^\\s*/\\s*(${NUM}(?:${RANGE_SEP}${NUM})?\\s*[A-Za-z]+\\.?)(?=[\\s,(]|$)`))
    if (alt) {
      notes.push(cleanSpaces(alt[1]))
      rest = rest.slice(alt[0].length)
    }
  }

  const item = splitNotes(rest, notes)
  if (!item) return fallback
  return build(item, notes, quantity, unit)
}

/** Scales a quantity from one serving count to another; unchanged when either count is unusable. */
export function scaleQuantity(quantity: number | undefined, fromServings?: number, toServings?: number): number | undefined {
  if (quantity === undefined) return undefined
  if (!fromServings || !toServings || fromServings <= 0 || toServings <= 0) return quantity
  return Math.round((quantity * toServings / fromServings + Number.EPSILON) * 100) / 100
}
