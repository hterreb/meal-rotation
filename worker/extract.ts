// Pure HTML -> recipe extraction: schema.org Recipe from JSON-LD (incl. @graph, arrays) and microdata,
// plus visible-text extraction for the AI fallback. No DOM: regex tokenizer, safe on hostile input.

import type { NutritionValues } from '../src/db/types'

export interface RawRecipe {
  title: string
  ingredients: string[]
  steps: string[]
  servings?: number
  /** Minutes. */
  totalTime?: number
  /** Unresolved image reference (may be relative). */
  image?: string
  /** Every image the structured data names, best first (the first one is `image`). */
  images?: string[]
  /** Nutrition of one serving as the page states it (schema.org NutritionInformation), only when complete and plausible. */
  nutrition?: NutritionValues
}

type Json = unknown
type Obj = Record<string, Json>

/** The named entities of U+00A0 to U+00FF, in code order. */
const LATIN1 = ('nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest ' +
  'Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig ' +
  'agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml').split(' ')

/** Names are case-sensitive (&Auml; and &auml; differ). */
const ENTITIES: Record<string, string> = {
  ...Object.fromEntries(LATIN1.map((name, i) => [name, String.fromCharCode(0xa0 + i)])),
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '', zwnj: '', ensp: ' ', emsp: ' ', thinsp: ' ',
  ndash: '-', mdash: '-', hellip: '...', minus: '−', frasl: '⁄', bull: '•', prime: '′', Prime: '″', permil: '‰', le: '≤', ge: '≥',
  lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„', lsaquo: '‹', rsaquo: '›', euro: '€', trade: '™',
  frac13: '⅓', frac23: '⅔', frac15: '⅕', frac25: '⅖', frac35: '⅗', frac45: '⅘', frac16: '⅙', frac56: '⅚', frac18: '⅛', frac38: '⅜', frac58: '⅝', frac78: '⅞',
  OElig: 'Œ', oelig: 'œ', Scaron: 'Š', scaron: 'š', Yuml: 'Ÿ',
}

const entity = (name: string): string | undefined => (Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : undefined)

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' '
    }
    // Exact name first; the lower-case try keeps "&AMP;" and "&NBSP;" working.
    return entity(e) ?? entity(e.toLowerCase()) ?? m
  })
}

/** Bytes searched for a `<meta>` charset. */
const META_WINDOW = 64 * 1024

/**
 * Page bytes as text: the charset of the Content-Type header, else of the meta tag, else UTF-8.
 * An unknown label falls back to UTF-8.
 */
export function decodeHtml(bytes: Uint8Array, headerCharset?: string): string {
  let label = headerCharset
  if (!label) {
    const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, META_WINDOW))
    label = /<meta\s[^<>]*?charset\s*=\s*(?:["']\s*)?([\w.:-]+)/i.exec(head)?.[1]
    // A meta tag that could be read as ASCII cannot be UTF-16 (HTML standard).
    if (label && /^utf-16/i.test(label)) label = undefined
  }
  try {
    return new TextDecoder(label || 'utf-8').decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}

/** Longest string cleaned or tag-stripped; real recipe fields are far shorter. */
const MAX_FIELD = 100_000

/** Tag stripper that cannot backtrack: `[^<>]` stops at the next `<`, so every character is read at most twice. */
const stripTags = (s: string): string => s.slice(0, MAX_FIELD).replace(/<[^<>]*>/g, ' ')

/** Strips tags and entities, collapses whitespace. */
export function cleanText(s: string): string {
  return decodeEntities(stripTags(s)).replace(/\s+/g, ' ').trim()
}

/** Replaces each `<!-- ... -->` with `repl`. Linear. An unclosed comment runs to the end (as in browsers) when `dropUnclosed`, else stays. */
function removeComments(s: string, repl: string, dropUnclosed: boolean): string {
  const parts: string[] = []
  let pos = 0
  for (;;) {
    const a = s.indexOf('<!--', pos)
    if (a < 0) break
    const b = s.indexOf('-->', a + 4)
    parts.push(s.slice(pos, a))
    if (b < 0) {
      if (!dropUnclosed) parts.push(s.slice(a))
      return parts.join('')
    }
    parts.push(repl)
    pos = b + 3
  }
  parts.push(s.slice(pos))
  return parts.join('')
}

/**
 * Replaces each `<name ...> ... </name>` block (name from `names`) with `repl`. Linear: one forward pass, and a name
 * with no closing tag anywhere is remembered so it is searched for once. An unclosed block runs to the end when
 * `dropUnclosed`, else its opening tag stays.
 */
function removeBlocks(s: string, names: string, repl: string, dropUnclosed: boolean): string {
  const open = new RegExp(`<(${names})\\b`, 'gi')
  const noClose = new Set<string>()
  const parts: string[] = []
  let pos = 0
  let m: RegExpExecArray | null
  while ((m = open.exec(s))) {
    const name = m[1].toLowerCase()
    if (noClose.has(name)) continue
    const close = new RegExp(`</${name}\\s*>`, 'gi')
    close.lastIndex = open.lastIndex
    const c = close.exec(s)
    if (!c) {
      if (dropUnclosed) {
        parts.push(s.slice(pos, m.index), repl)
        return parts.join('')
      }
      noClose.add(name)
      continue
    }
    parts.push(s.slice(pos, m.index), repl)
    pos = c.index + c[0].length
    open.lastIndex = pos
  }
  parts.push(s.slice(pos))
  return parts.join('')
}

/** Every `<tag ...>` opening for `name` as [start, end) ranges, each ending at the next `>`. Linear: scanning resumes after that `>`. */
function openingTags(html: string, name: string): Array<[number, number]> {
  const re = new RegExp(`<${name}\\b`, 'gi')
  const out: Array<[number, number]> = []
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    const gt = html.indexOf('>', re.lastIndex)
    if (gt < 0) break
    out.push([m.index, gt + 1])
    re.lastIndex = gt + 1
  }
  return out
}

const asArray = (v: Json): Json[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v])
const isObj = (v: Json): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

function typesOf(node: Obj): string[] {
  return asArray(node['@type']).map((t) => String(t).replace(/^.*[/#]/, '').toLowerCase())
}

function collectRecipeNodes(value: Json, out: Obj[], depth = 0): void {
  if (depth > 8) return
  if (Array.isArray(value)) {
    for (const v of value) collectRecipeNodes(v, out, depth + 1)
    return
  }
  if (!isObj(value)) return
  if (typesOf(value).includes('recipe')) out.push(value)
  if (value['@graph']) collectRecipeNodes(value['@graph'], out, depth + 1)
  if (value.mainEntity) collectRecipeNodes(value.mainEntity, out, depth + 1)
  if (value.itemListElement) collectRecipeNodes(value.itemListElement, out, depth + 1)
  if (value.item) collectRecipeNodes(value.item, out, depth + 1)
}

export function parseJsonLdBlocks(html: string): Json[] {
  const blocks: Json[] = []
  // indexOf-style scan: find `<script`, the next `>`, check `type` in that tag only, then the closing tag.
  const close = /<\/script\s*>/gi
  let from = 0
  for (const [start, end] of openingTags(html, 'script')) {
    if (start < from || !/type\s*=\s*["']?application\/ld\+json/i.test(html.slice(start, end))) continue
    close.lastIndex = end
    const c = close.exec(html)
    if (!c) break // no closing tag anywhere after this point
    from = c.index + c[0].length
    let text = html.slice(end, c.index).trim().replace(/^<!\[CDATA\[|\]\]>$/g, '')
    if (!text) continue
    try {
      blocks.push(JSON.parse(text))
    } catch {
      // Some sites emit raw control characters inside strings.
      try {
        text = text.replace(/[\u0000-\u001f]+/g, ' ')
        blocks.push(JSON.parse(text))
      } catch { /* skip unparseable block */ }
    }
  }
  return blocks
}

// ---------- microdata ----------

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])

interface Frame {
  tag: string
  scope?: Obj
  prop?: string
  value?: string
  /** Index of the first text token inside this element. */
  from: number
  /** Nearest itemscope at or below this frame. */
  near?: Obj
}

/** Itemprop text built per page from nested elements. Only crafted nesting comes near it. */
const MICRODATA_TEXT_BUDGET = 1_000_000

function attr(attrs: string, name: string): string | undefined {
  const m = attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i'))
  return m ? decodeEntities(m[1] ?? m[2] ?? m[3] ?? '') : undefined
}
const hasAttr = (attrs: string, name: string): boolean => new RegExp(`(?:^|\\s)${name}(?=[\\s=/]|$)`, 'i').test(attrs)

function addProp(scope: Obj, prop: string, value: Json): void {
  const cur = scope[prop]
  if (cur === undefined) scope[prop] = value
  else if (Array.isArray(cur)) cur.push(value)
  else scope[prop] = [cur, value]
}

/** Builds a JSON-LD-like tree of every itemscope in the document and returns the top-level scopes. */
export function parseMicrodata(html: string): Obj[] {
  const body = removeBlocks(removeComments(html, '', true), 'script|style', '', true)
  const roots: Obj[] = []
  const stack: Frame[] = []
  // Hand-written tokenizer: a regex for the tag attributes backtracks quadratically on a tag that never closes.
  const head = /<(\/?)([a-zA-Z][\w:-]*)/y
  const tagEnd = (from: number): number => {
    for (let k = from; k < body.length; k++) {
      const c = body[k]
      if (c === '>') return k
      if (c === '"' || c === "'") {
        k = body.indexOf(c, k + 1)
        if (k < 0) return -1
      }
    }
    return -1
  }
  // Constant work per token: text is stored once (a frame keeps an index into it), each frame knows its nearest
  // scope, and a count per tag name skips a closing tag with nothing open to close.
  const texts: string[] = []
  const openCount = new Map<string, number>()
  let budget = MICRODATA_TEXT_BUDGET
  const nearestScope = (): Obj | undefined => stack[stack.length - 1]?.near
  const bubble = (text: string) => {
    texts.push(text)
  }
  /** The element's text from `from` on, up to the MAX_FIELD characters that cleanText reads. */
  const textSince = (from: number): string => {
    let s = ''
    for (let k = from; k < texts.length && s.length < MAX_FIELD && budget > 0; k++) {
      s += texts[k]
      budget -= texts[k].length
    }
    return s
  }
  let guard = 0
  let i = 0
  while (i < body.length && guard++ < 400000) {
    if (body[i] !== '<') {
      let j = body.indexOf('<', i)
      if (j < 0) j = body.length
      bubble(body.slice(i, j))
      i = j
      continue
    }
    head.lastIndex = i
    const m = head.exec(body)
    if (!m) {
      i++ // stray '<'
      continue
    }
    const end = tagEnd(head.lastIndex)
    if (end < 0) {
      // Unterminated tag: no later tag can end either, so the rest is text.
      bubble(body.slice(i + 1))
      break
    }
    const attrs = body.slice(head.lastIndex, end)
    i = end + 1
    const closing = m[1] === '/'
    const tag = m[2].toLowerCase()
    if (closing) {
      // Pop to the matching open tag (tolerates unclosed <li>, <p>).
      if (!openCount.get(tag)) continue
      let f: Frame
      do {
        f = stack.pop()!
        openCount.set(f.tag, openCount.get(f.tag)! - 1)
        if (f.prop) {
          const parent = nearestScope()
          if (parent) addProp(parent, f.prop, f.scope ?? f.value ?? cleanText(textSince(f.from)))
        }
        if (f.scope && !f.prop && !nearestScope()) roots.push(f.scope)
      } while (f.tag !== tag)
      continue
    }
    const isScope = hasAttr(attrs, 'itemscope')
    const prop = attr(attrs, 'itemprop')?.split(/\s+/)[0]
    let scope: Obj | undefined
    if (isScope) {
      scope = {}
      const type = attr(attrs, 'itemtype')
      if (type) scope['@type'] = type.split(/\s+/).map((t) => t.replace(/^.*[/#]/, ''))
    }
    let value: string | undefined
    if (prop && !isScope) {
      value = attr(attrs, 'content')
      if (value === undefined && (tag === 'img' || tag === 'source')) value = attr(attrs, 'src')
      if (value === undefined && (tag === 'a' || tag === 'link')) value = attr(attrs, 'href')
      if (value === undefined && (tag === 'time')) value = attr(attrs, 'datetime')
    }
    if (VOID_TAGS.has(tag) || /\/\s*$/.test(attrs)) {
      const parent = nearestScope()
      if (prop && parent && value !== undefined) addProp(parent, prop, value)
      if (scope && !prop && !parent) roots.push(scope)
      continue
    }
    stack.push({ tag, scope, prop, value, from: texts.length, near: scope ?? nearestScope() })
    openCount.set(tag, (openCount.get(tag) ?? 0) + 1)
  }
  while (stack.length) {
    const f = stack.pop()!
    if (f.scope && !f.prop && !nearestScope()) roots.push(f.scope)
  }
  return roots
}

// ---------- normalisation ----------

function textOf(v: Json): string {
  if (typeof v === 'string') return cleanText(v)
  if (typeof v === 'number') return String(v)
  if (isObj(v)) return textOf(v.text ?? v.name ?? '')
  return ''
}

function stepsOf(v: Json, depth = 0): string[] {
  if (depth > 4) return []
  if (typeof v === 'string') {
    const t = v.includes('<') ? v.slice(0, MAX_FIELD).replace(/<\/(p|li|div|br)\s*>|<br\s*\/?>/gi, '\n') : v
    return decodeEntities(stripTags(t))
      .split(/\r?\n+/)
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
  }
  if (Array.isArray(v)) return v.flatMap((x) => stepsOf(x, depth + 1))
  if (isObj(v)) {
    if (v.itemListElement) return stepsOf(v.itemListElement, depth + 1)
    const t = textOf(v.text ?? v.name)
    return t ? [t] : []
  }
  return []
}

export function parseDurationMinutes(v: Json): number | undefined {
  if (typeof v !== 'string') return undefined
  const m = v.trim().match(/^P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i)
  if (!m) return undefined
  const [, y, mo, w, d, h, mi, s] = m.map((x) => (x === undefined ? 0 : Number(x)))
  // Years and months are not meaningful for cooking; ignore them.
  void y; void mo
  const minutes = w * 7 * 1440 + d * 1440 + h * 60 + mi + Math.round(s / 60)
  return minutes > 0 ? Math.round(minutes) : undefined
}

/** First number in a short text (decimal comma allowed) and the unit word after it. Linear: the text is cut to 60 characters. */
function quantityOf(v: Json): { n: number; unit: string } | undefined {
  const first = asArray(v)[0]
  if (typeof first === 'number') return Number.isFinite(first) ? { n: first, unit: '' } : undefined
  const text = (isObj(first) ? textOf(first) : typeof first === 'string' ? first : '').slice(0, 60)
  const m = text.match(/(-?\d+(?:[.,]\d+)?)\s*([a-zA-Zµ]*)/)
  if (!m) return undefined
  const n = parseFloat(m[1].replace(',', '.'))
  return Number.isFinite(n) ? { n, unit: m[2].toLowerCase() } : undefined
}

/** Grams from "12 g", "420 mg", "12"; undefined for other units. */
function gramsOf(v: Json, bareUnit: 'g' | 'mg' = 'g'): number | undefined {
  const q = quantityOf(v)
  if (!q) return undefined
  const unit = q.unit || bareUnit
  if (unit === 'g' || unit === 'gram' || unit === 'gramm' || unit === 'grams') return q.n
  if (unit === 'mg') return q.n / 1000
  if (unit === 'µg' || unit === 'mcg') return q.n / 1e6
  return undefined
}

function kcalOf(v: Json): number | undefined {
  const first = asArray(v)[0]
  if (typeof first === 'number') return first
  const text = (typeof first === 'string' ? first : isObj(first) ? textOf(first) : '').slice(0, 60)
  const kcal = text.match(/(-?\d+(?:[.,]\d+)?)\s*kcal/i)
  if (kcal) return parseFloat(kcal[1].replace(',', '.'))
  const q = quantityOf(text)
  if (!q) return undefined
  if (q.unit === 'kj') return q.n / 4.184
  return q.unit === '' || q.unit === 'cal' || q.unit === 'kalorien' || q.unit === 'calories' ? q.n : undefined
}

/** schema.org `nutrition` (per serving). Null unless energy, fat, saturates, sugars and salt are all present and plausible. */
export function nutritionOf(v: Json): NutritionValues | undefined {
  const node = asArray(v).find(isObj)
  if (!node) return undefined
  const energy = kcalOf(node.calories)
  const fat = gramsOf(node.fatContent)
  const saturates = gramsOf(node.saturatedFatContent)
  const sugars = gramsOf(node.sugarContent)
  const carbohydrate = gramsOf(node.carbohydrateContent)
  const fibre = gramsOf(node.fiberContent)
  const protein = gramsOf(node.proteinContent)
  // A bare sodium number is mg when it is 10 or more (pages write "420"), else g.
  const sodiumQ = quantityOf(node.sodiumContent)
  const sodium = sodiumQ ? gramsOf(node.sodiumContent, sodiumQ.n >= 10 ? 'mg' : 'g') : undefined
  const salt = gramsOf(node.saltContent) ?? (sodium !== undefined ? sodium * 2.5 : undefined)
  if (energy === undefined || fat === undefined || saturates === undefined || sugars === undefined || salt === undefined) return undefined
  const out: NutritionValues = { energyKcal: energy, fat, saturates, sugars, salt }
  if (carbohydrate !== undefined) out.carbohydrate = carbohydrate
  if (fibre !== undefined) out.fibre = fibre
  if (protein !== undefined) out.protein = protein
  const weight = quantityOf(node.servingSize)
  if (weight && (weight.unit === 'g' || weight.unit === 'gram' || weight.unit === 'grams') && weight.n > 0 && weight.n <= 3000) out.servingWeight = weight.n
  return plausibleNutrition(out) ? out : undefined
}

/** Non-negative, energy under 5000 kcal and no mass over 1000 g per serving. */
export function plausibleNutrition(n: NutritionValues): boolean {
  const grams = [n.fat, n.saturates, n.carbohydrate, n.sugars, n.fibre, n.protein, n.salt]
  return Number.isFinite(n.energyKcal) && n.energyKcal >= 0 && n.energyKcal < 5000 && grams.every((g) => g === undefined || (Number.isFinite(g) && g >= 0 && g <= 1000))
}

function servingsOf(v: Json): number | undefined {
  for (const x of asArray(v)) {
    const m = String(isObj(x) ? textOf(x) : x).match(/\d+/)
    if (m) {
      const n = parseInt(m[0], 10)
      if (n >= 1 && n <= 100) return n
    }
  }
  return undefined
}

/** All image references in an `image` value: string, array, ImageObject (url / contentUrl / @id), nested. */
function imagesOf(v: Json, depth = 0): string[] {
  if (depth > 4) return []
  const out: string[] = []
  for (const x of asArray(v)) {
    if (typeof x === 'string') {
      if (x.trim()) out.push(decodeEntities(x.trim()))
    } else if (isObj(x)) {
      out.push(...imagesOf(x.url ?? x.contentUrl ?? x['@id'], depth + 1))
    }
  }
  return out
}

export function normalizeRecipeNode(node: Obj): RawRecipe | null {
  const title = textOf(node.name ?? node.headline)
  const ingredients = asArray(node.recipeIngredient ?? node.ingredients).map(textOf).filter(Boolean)
  if (!title || ingredients.length === 0) return null
  const steps = stepsOf(node.recipeInstructions)
  const total = parseDurationMinutes(node.totalTime) ?? ((parseDurationMinutes(node.prepTime) ?? 0) + (parseDurationMinutes(node.cookTime) ?? 0) || undefined)
  const images = imagesOf(node.image)
  const nutrition = nutritionOf(node.nutrition)
  return {
    title,
    ingredients,
    steps,
    servings: servingsOf(node.recipeYield),
    totalTime: total,
    image: images[0],
    images,
    ...(nutrition ? { nutrition } : {}),
  }
}

/** Best structured Recipe in the page (JSON-LD first, then microdata), or null. */
export function extractStructuredRecipe(html: string): RawRecipe | null {
  const nodes: Obj[] = []
  for (const block of parseJsonLdBlocks(html)) collectRecipeNodes(block, nodes)
  for (const n of nodes) {
    const r = normalizeRecipeNode(n)
    if (r) return r
  }
  if (/itemscope/i.test(html) && /schema\.org\/Recipe/i.test(html)) {
    const micro: Obj[] = []
    const walk = (s: Obj) => {
      if (typesOf(s).includes('recipe')) micro.push(s)
      for (const v of Object.values(s)) for (const x of asArray(v)) if (isObj(x)) walk(x)
    }
    for (const root of parseMicrodata(html)) walk(root)
    for (const n of micro) {
      const r = normalizeRecipeNode(n)
      if (r) return r
    }
  }
  return null
}

/** Visible page text for the AI fallback, capped. */
export function visibleText(html: string, maxChars = 12000): string {
  const t = removeBlocks(removeComments(html, ' ', false), 'script|style|noscript|svg|nav|header|footer|aside|form|iframe', ' ', false)
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)\s*>|<br\s*\/?>/gi, '\n')
    .replace(/<[^<>]*>/g, ' ')
  return decodeEntities(t)
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, maxChars)
}

/** Page-level pictures (og:image in either attribute order, then twitter:image), best first. */
export function ogImages(html: string): string[] {
  const out = new Set<string>()
  for (const [start, end] of openingTags(html, 'meta')) {
    const tag = html.slice(start, end)
    const attrs = tag.replace(/^<meta/i, '').replace(/\/?>$/, '')
    const key = (attr(attrs, 'property') ?? attr(attrs, 'name'))?.toLowerCase()
    if (key !== 'og:image' && key !== 'og:image:secure_url' && key !== 'twitter:image' && key !== 'twitter:image:src') continue
    const c = attr(attrs, 'content')?.trim()
    if (c) out.add(c)
  }
  return [...out]
}

/** First page-level picture, if any. */
export function ogImage(html: string): string | undefined {
  return ogImages(html)[0]
}

export function pageTitle(html: string): string | undefined {
  const [open] = openingTags(html, 'title')
  if (!open) return undefined
  const close = /<\/title>/i.exec(html.slice(open[1]))
  return close ? cleanText(html.slice(open[1], open[1] + close.index)) || undefined : undefined
}
