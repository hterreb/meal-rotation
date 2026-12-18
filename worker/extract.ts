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

/** Strips tags and entities, collapses whitespace. */
export function cleanText(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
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
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    let text = m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g, '')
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
  text: string
  value?: string
}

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
  const body = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
  const roots: Obj[] = []
  const stack: Frame[] = []
  const re = /<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g
  let m: RegExpExecArray | null
  const nearestScope = (): Obj | undefined => {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].scope) return stack[i].scope
    return undefined
  }
  const bubble = (text: string) => {
    for (const f of stack) f.text += text
  }
  let guard = 0
  while ((m = re.exec(body)) && guard++ < 400000) {
    if (m[4] !== undefined) {
      bubble(m[4])
      continue
    }
    const closing = m[1] === '/'
    const tag = m[2].toLowerCase()
    const attrs = m[3] ?? ''
    if (closing) {
      // Pop to the matching open tag (tolerates unclosed <li>, <p>).
      let idx = -1
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i].tag === tag) { idx = i; break }
      if (idx < 0) continue
      while (stack.length > idx) {
        const f = stack.pop()!
        if (f.prop) {
          const parent = nearestScope()
          const val: Json = f.scope ?? (f.value !== undefined ? f.value : cleanText(f.text))
          if (parent) addProp(parent, f.prop, val)
        }
        if (f.scope && !f.prop && !nearestScope()) roots.push(f.scope)
      }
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
    stack.push({ tag, scope, prop, text: '', value })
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
    const t = v.includes('<') ? v.replace(/<\/(p|li|div|br)\s*>|<br\s*\/?>/gi, '\n') : v
    return decodeEntities(t.replace(/<[^>]*>/g, ' '))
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
  const t = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)\s*>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
  return decodeEntities(t)
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, maxChars)
}

/** Page-level pictures (og:image in either attribute order, then twitter:image), best first. */
export function ogImages(html: string): string[] {
  const out: string[] = []
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs = tag.replace(/^<meta/i, '').replace(/\/?>$/, '')
    const key = (attr(attrs, 'property') ?? attr(attrs, 'name'))?.toLowerCase()
    if (key !== 'og:image' && key !== 'og:image:secure_url' && key !== 'twitter:image' && key !== 'twitter:image:src') continue
    const c = attr(attrs, 'content')?.trim()
    if (c && !out.includes(c)) out.push(c)
  }
  return out
}

/** First page-level picture, if any. */
export function ogImage(html: string): string | undefined {
  return ogImages(html)[0]
}

export function pageTitle(html: string): string | undefined {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  return m ? cleanText(m[1]) || undefined : undefined
}
