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
// "1-1/2" is one and a half, not the range 1 to 1/2: only with a proper kitchen fraction.
const HYPHEN_MIXED = '\\d+-(?:1/2|1/3|2/3|1/4|3/4|1/8|3/8|5/8|7/8)'
const NUM = `(?:\\d+\\s*${FRAC}|${HYPHEN_MIXED}|\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?|${FRAC})`
const RANGE_SEP = '(?:\\s*[-–—]\\s*|\\s+(?:to|bis)\\s+)'
const RANGE_RE = new RegExp(`^(?!${HYPHEN_MIXED}(?![\\d/]|\\s*[-–—]))(${NUM})${RANGE_SEP}(${NUM})(?![\\d/])`, 'i')
const NUM_RE = new RegExp(`^(${NUM})(?![\\d/])`)
const PACK = 'tins?|cans?|dosen|dose|jars?|gl[aä]ser|glas|packs?|packungen|packung|packets?|packages?|bottles?|flaschen|flasche'
const MEASURED = new Set(['g', 'kg', 'ml', 'l'])
/** One unit word; "fl oz" is the only unit of two words. Use with the `i` flag. */
const UNIT_WORD = '(?:fl(?:uid)?\\.?\\s*(?:oz|ounces?)(?![a-zäöüß])|[a-zäöüß]+)'
/** A second measure for the same amount: "/14oz", "/ 5 - 6 oz". */
const ALT = `\\s*/\\s*(${NUM}(?:${RANGE_SEP}${NUM})?\\s*${UNIT_WORD}\\.?)`
const ALT_RE = new RegExp(`^${ALT}(?=[\\s,(]|$)`, 'i')
/** A word between the number and the unit, "1 heaped tsp", "2 gehäufte EL": it goes into the note. */
const SIZE_WORD = '(?:heaped|heaping|level|rounded|generous|good|scant|large|small|big|medium|geh\\.|gestr\\.|(?:geh(?:ä|ae)uft|gestrichen|gut|knapp|gro(?:ß|ss)|klein)(?:e[rsn]?)?)'
const SIZED_UNIT_RE = new RegExp(`^\\s*(${SIZE_WORD})\\s+(?=(${UNIT_WORD})\\.?(?=[\\s,(/]|$))`, 'i')
const ARTICLE_RE = new RegExp(`^(?:an?|ein|eine|einen)\\s+(?=(?:${SIZE_WORD}\\s+)?(${UNIT_WORD})\\.?(?=\\s|$))`, 'i')
// Thousands or decimal? One separator with exactly three digits after it ("1,000", "1.500") is thousands only before
// g or ml, where a third decimal place makes no sense. Everywhere else it is a decimal: "1,5 kg", "1,250 kg", "0.125 l".
const SMALL_UNIT = '(?:g|gr|gramm|grams?|grammes|ml|millilit(?:er|re)s?)(?![a-zäöüß])'
const THOUSANDS_RE = new RegExp(`(?<![\\d.,/])([1-9]\\d{0,2})[.,](\\d{3})(?=(?:${RANGE_SEP}\\d+(?:[.,]\\d+)?)?\\s*${SMALL_UNIT})`, 'gi')
/** "juice of 1 lemon", "Saft einer Zitrone": the fruit is what you buy, the part you use goes into the note. */
const PART_OF_RE = /^((?:zest and juice|juice and zest|juice|zest|rind) (?:of|from)|(?:Saft und (?:Abrieb|Schale)|Abrieb und Saft|Saft|Abrieb|Schale)(?: von)?) /i

/** Plural endings written as an option, "Zehe/n", "Zweig/e", "unit(s)": dropped. "400g/14oz" has a digit and stays. */
const PLURAL_OPTION = /(?<=[a-zäöüß]{3})(?:\/(?:en|n|e|s)(?![a-zäöüß\d])|\((?:es|en|s|n|e)\))/gi
/** After the unit, "1 TL, gehäuft Majoran", "1 TL gestr. Zucker": how full the spoon is goes into the note. */
const FILL_RE = /^\s*,?\s*((?:gehäuft|gestrichen)(?:e[rsn]?)?|geh\.|gestr\.|heaped|heaping|level|rounded)(?=[\s,])\s*,?/i
/** Words that describe a food but do not name it: before a comma they are not the item, "geschälte, ganze Tomaten". */
const DESCRIBING = /^(?:(?:geschält|ganz|gehackt|gewürfelt|frisch|getrocknet|gekocht|gegart|groß|klein|reif|rot|grün|gelb|weiß|mager|festkochend|mehligkochend)(?:e[rmsn]?)?|fein|grob|boneless|skinless|skin-on|bone-in|whole|peeled|fresh|dried|cooked|raw|large|small|medium|ripe|lean|firm|frozen|chopped|finely|roughly)$/i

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
  const mixed = t.match(/^(?:(\d+)[\s-]+)?(\d+)\/(\d+)$/)
  if (mixed) {
    const d = Number(mixed[3])
    return d === 0 ? NaN : (mixed[1] ? Number(mixed[1]) : 0) + Number(mixed[2]) / d
  }
  return Number(t.replace(',', '.'))
}

function cleanSpaces(s: string): string {
  return s.replace(/\s+/g, ' ').trim()
}

/** Takes the outermost matched pairs of parentheses out of the text, nested ones included; one pass. */
function takeParentheses(text: string, notes: string[]): string {
  const open: number[] = []
  const pairs: [number, number][] = []
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') open.push(i)
    else if (text[i] === ')' && open.length) {
      const start = open.pop()!
      while (pairs.length && pairs[pairs.length - 1][0] > start) pairs.pop()
      pairs.push([start, i])
    }
  }
  let rest = ''
  let from = 0
  for (const [start, end] of pairs) {
    // "((optional))" is one pair of brackets written twice.
    const inner = text.slice(start + 1, end).trim().replace(/^\(([^()]*)\)$/, '$1')
    if (inner) notes.push(inner)
    rest += `${text.slice(from, start)} `
    from = end + 1
  }
  return rest + text.slice(from)
}

/** Splits the item text from notes: parentheses and everything after the first comma that follows a noun. */
function splitNotes(text: string, notes: string[]): string {
  const parts = takeParentheses(text, notes).split(',')
  const noun = parts.findIndex((p) => p.trim().split(/\s+/).some((w) => w && !DESCRIBING.test(w)))
  const cut = Math.max(noun, 0) + 1
  const tail = parts.slice(cut).join(',').trim()
  if (tail) notes.push(tail)
  return cleanSpaces(parts.slice(0, cut).join(' ')).replace(/^[-–—:•*]+\s*/, '').replace(/(?<![:;])[:;]+$/, '').trim()
}

/** Moves a second measure at the start of `rest` into the note. */
function takeAlt(rest: string, notes: string[]): string {
  const alt = rest.match(ALT_RE)
  if (!alt) return rest
  notes.push(cleanSpaces(alt[1]))
  return rest.slice(alt[0].length)
}

/** "juice of half a lemon" -> ["½ lemon", "juice of"]; other lines pass unchanged. */
function partOfFruit(s: string): [string, string?] {
  const m = s.match(PART_OF_RE)
  if (!m) return [s]
  const rest = s.slice(m[0].length)
    .replace(/^(?:half an? |(?:einer )?halben )/i, '½ ')
    .replace(/^(?:an?|einer|eines) /i, '1 ')
  return NUM_RE.test(rest) ? [rest, m[1]] : [s]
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
  s = s.replace(THOUSANDS_RE, '$1$2').replace(PLURAL_OPTION, '')

  const notes: string[] = []
  const [fruit, part] = partOfFruit(s)
  s = fruit
  if (part) notes.push(part)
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
    const art = s.match(ARTICLE_RE)
    if (art && normalizeAmount(1, art[1])) {
      quantity = 1
      rest = ' ' + s.slice(art[0].length)
    }
  }

  let unit: string | undefined
  // Multipack "2 x 400 g tins chopped tomatoes": 2 packs of 400 g = 800 g; the pack count goes into the note.
  const multi = quantity !== undefined && !range ? rest.match(new RegExp(`^\\s*[x×]\\s*(${NUM})\\s*(${UNIT_WORD})\\.?(?=[\\s/]|$)`, 'i')) : null
  if (multi) {
    const each = parseNumber(multi[1])
    const norm = Number.isNaN(each) ? undefined : normalizeAmount(each * (quantity as number), multi[2])
    if (norm) {
      const packs = quantity as number
      quantity = norm.quantity
      unit = norm.unit
      rest = takeAlt(rest.slice(multi[0].length), notes)
      const pack = rest.match(/^\s*(tins?|cans?|dosen|dose|jars?|gl[aä]ser|glas|packs?|packungen|packung|packets?|packages?|bottles?|flaschen|flasche)(?=\s|$)/i)
      notes.push(pack ? `${packs} ${pack[1]}` : `${packs} x`)
      if (pack) rest = rest.slice(pack[0].length)
    }
  }
  // Sized containers "1 (15 oz.) can", "3 15oz. cans", "2 14-ounce cans beans": count x size, the count goes into the note.
  const sized = quantity !== undefined && !unit && !range
    ? rest.match(new RegExp(`^\\s*\\(?\\s*(${NUM})\\s*-?\\s*(${UNIT_WORD})\\.?(?:${ALT})?\\s*\\)?[\\s-]*(${PACK})(?=\\s|$)`, 'i'))
    : null
  if (sized) {
    const each = parseNumber(sized[1] ?? '')
    const norm = Number.isNaN(each) ? undefined : normalizeAmount(each * (quantity as number), sized[2] ?? '')
    if (norm?.unit && MEASURED.has(norm.unit)) {
      notes.push(`${quantity} ${sized[4]}`)
      if (sized[3]) notes.push(cleanSpaces(sized[3]))
      quantity = norm.quantity
      unit = norm.unit
      rest = rest.slice(sized[0].length)
    }
  }
  if (quantity !== undefined && !unit) {
    const size = rest.match(SIZED_UNIT_RE)
    if (size && normalizeAmount(1, size[2])) {
      notes.push(size[1])
      rest = rest.slice(size[0].length)
    }
    // "14-ounce can diced tomatoes", "250-g-Packung Quark": hyphens may join the number, the unit and the container.
    const u = rest.match(new RegExp(`^(?:\\s*|-)(${UNIT_WORD})\\.?(?=[\\s,(/]|-(?:${PACK})(?:\\s|$)|$)`, 'i'))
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
    rest = takeAlt(rest, notes)
    const fill = rest.match(FILL_RE)
    if (fill) {
      notes.push(fill[1])
      rest = rest.slice(fill[0].length)
    }
  }

  let item = splitNotes(rest, notes)
  if (!item) return fallback
  // "2 Knoblauchzehen", "2 garlic cloves": the clove is the unit, so the line merges with "2 cloves garlic".
  const garlic = quantity !== undefined && (!unit || unit === 'piece') ? item.match(/(knoblauch)zehen?$|(garlic) cloves?$/i) : null
  if (garlic) {
    item = item.slice(0, garlic.index) + (garlic[1] ?? garlic[2])
    unit = 'clove'
  }
  return build(item, notes, quantity, unit)
}

/** Scales a quantity from one serving count to another; unchanged when either count is unusable. */
export function scaleQuantity(quantity: number | undefined, fromServings?: number, toServings?: number): number | undefined {
  if (quantity === undefined) return undefined
  if (!fromServings || !toServings || fromServings <= 0 || toServings <= 0) return quantity
  return Math.round((quantity * toServings / fromServings + Number.EPSILON) * 100) / 100
}
