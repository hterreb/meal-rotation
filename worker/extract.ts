// Pure HTML -> recipe extraction: schema.org Recipe from JSON-LD (incl. @graph, arrays) and microdata,
// plus visible-text extraction for the AI fallback. No DOM: regex tokenizer, safe on hostile input.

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
}

type Json = unknown
type Obj = Record<string, Json>

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...', deg: '°' }

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' '
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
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
  return {
    title,
    ingredients,
    steps,
    servings: servingsOf(node.recipeYield),
    totalTime: total,
    image: images[0],
    images,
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
