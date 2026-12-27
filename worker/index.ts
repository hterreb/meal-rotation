import {
  LIMITS, TURNSTILE_ACTION, TURNSTILE_HEADER,
  type BringRequest, type BringResponse, type ImportedRecipe, type ImportPictureResponse, type ImportUrlImageResponse, type ImportUrlResponse,
  type Lang, type LinkResponse, type ScanResponse, type TagsResponse,
} from '../src/api/contract'
import * as Sentry from '@sentry/cloudflare'
import { sentryOptions } from './sentry'
import { aiExtractFromImages, aiExtractFromText, aiLink, aiScan, aiTags } from './ai'
import { deeplinkFor, renderBringPage, renderGone, signToken, verifyToken, decodePayload } from './bring'
import { coerceNutrition, strings, str, num, withEffortFallback } from './coerce'
import type { Env } from './env'
import { decodeHtml, extractStructuredRecipe, ogImages, visibleText, type RawRecipe } from './extract'
import { HttpError, checkFetchUrl, errorResponse, fail, json, readBodyCapped, safeFetch, toBase64 } from './http'

const HTML_MAX = 2 * 1024 * 1024
const HTML_TYPES = /^(text\/html|application\/xhtml\+xml)$/

async function readJson(request: Request, maxBytes = 256 * 1024): Promise<Record<string, unknown>> {
  // A cross-site form cannot send application/json without a CORS preflight, so this also closes simple-request CSRF.
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) throw fail('bad_request')
  const bytes = await readBodyCapped(request, maxBytes)
  try {
    const v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) return v as Record<string, unknown>
  } catch { /* fall through */ }
  throw fail('bad_request')
}

const langOf = (v: unknown): Lang => (v === 'de' ? 'de' : 'en')

async function rateLimit(limiter: RateLimit, request: Request): Promise<void> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
  const { success } = await limiter.limit({ key: ip })
  if (!success) throw fail('rate_limited')
}

async function verifyTurnstile(env: Env, request: Request): Promise<void> {
  const token = request.headers.get(TURNSTILE_HEADER)
  if (!token || token.length > 4096) throw fail('turnstile_failed')
  const body = new FormData()
  body.set('secret', env.TURNSTILE_SECRET)
  body.set('response', token)
  const ip = request.headers.get('cf-connecting-ip')
  if (ip) body.set('remoteip', ip)
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(5000) })
    const data = (await res.json()) as { success?: boolean; hostname?: string; action?: string }
    // The token must come from our widget (action) on our site (hostname). Local dev (localhost) skips both checks:
    // Cloudflare's test keys answer with hostname example.com and no action.
    const host = new URL(request.url).hostname
    const local = host === 'localhost' || host === '127.0.0.1'
    if (data.success === true && (local || (data.hostname === host && data.action === TURNSTILE_ACTION))) return
  } catch { /* treat as failed */ }
  throw fail('turnstile_failed')
}

async function aiGuard(env: Env, request: Request): Promise<void> {
  await rateLimit(env.AI_LIMITER, request)
  await verifyTurnstile(env, request)
}

/** Reads and validates uploaded images; returns data URLs. Photos are never stored or logged. */
/** Image type from the first bytes. The declared File.type is never trusted. */
export function sniffImage(b: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png'
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp'
  return null
}

/** Longest accepted side of an uploaded photo, px. Equals UPLOAD_EDGE in src/features/recipes/images.ts (every upload is downscaled to it); keep them in step. */
const MAX_IMAGE_EDGE = 1600

/** Width and height from the header bytes of a JPEG, PNG or WEBP (already sniffed). null when they cannot be read. */
export function imageSize(b: Uint8Array, type: 'image/jpeg' | 'image/png' | 'image/webp'): { w: number; h: number } | null {
  const u16 = (i: number) => (b[i] << 8) | b[i + 1]
  const u32 = (i: number) => u16(i) * 65536 + u16(i + 2)
  const l16 = (i: number) => b[i] | (b[i + 1] << 8)
  const l24 = (i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)
  const tag = (i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3])
  if (type === 'image/png') {
    return b.length >= 24 && tag(12) === 'IHDR' ? { w: u32(16), h: u32(20) } : null
  }
  if (type === 'image/webp') {
    if (b.length < 25) return null
    const kind = tag(12)
    if (kind !== 'VP8L' && b.length < 30) return null
    if (kind === 'VP8 ') return b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a ? { w: l16(26) & 0x3fff, h: l16(28) & 0x3fff } : null
    if (kind === 'VP8L') return b[20] === 0x2f ? { w: 1 + (l16(21) & 0x3fff), h: 1 + (((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)) & 0x3fff) } : null
    if (kind === 'VP8X') return { w: 1 + l24(24), h: 1 + l24(27) }
    return null
  }
  // JPEG: walk the marker segments up to the first start-of-frame (SOF0-SOF15 except DHT, JPG, DAC; progressive is SOF2).
  let i = 2
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null
    const m = b[i + 1]
    if (m === 0xff) { i++; continue }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue }
    if (m === 0xd9 || m === 0xda) return null
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return i + 9 <= b.length ? { w: u16(i + 7), h: u16(i + 5) } : null
    i += 2 + u16(i + 2)
  }
  return null
}

/** Like sniffImage, plus GIF and AVIF: page pictures only (uploads stay JPEG/PNG/WEBP). */
function sniffPageImage(b: Uint8Array): string | null {
  const t = sniffImage(b)
  if (t) return t
  const s = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to))
  if (b.length > 12 && /^GIF8[79]a$/.test(s(0, 6))) return 'image/gif'
  if (b.length > 12 && s(4, 8) === 'ftyp' && /^avi[fs]$/.test(s(8, 12))) return 'image/avif'
  return null
}

/** Reads and validates uploaded images; returns data URLs. Photos are never stored or logged. */
async function readImages(request: Request, max: number): Promise<{ images: string[]; lang: Lang }> {
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) throw fail('bad_request')
  // Hard cap on the real body size, not only the declared content-length.
  const bytes = await readBodyCapped(request, LIMITS.uploadBytes + 64 * 1024)
  let form: FormData
  try {
    form = await new Response(bytes, { headers: { 'content-type': request.headers.get('content-type')! } }).formData()
  } catch {
    throw fail('bad_request')
  }
  const files = form.getAll('images').filter((f): f is File => typeof f !== 'string')
  if (files.length < 1 || files.length > max) throw fail('bad_request')
  const images: string[] = []
  let total = 0
  for (const f of files) {
    if (f.size > LIMITS.imageBytes) throw fail('too_large')
    total += f.size
    if (total > LIMITS.uploadBytes) throw fail('too_large')
    const data = new Uint8Array(await f.arrayBuffer())
    const type = sniffImage(data)
    if (!type) throw fail('bad_request')
    // Cost control: the client downsizes to MAX_IMAGE_EDGE; refuse anything bigger, or anything whose size cannot be read.
    const size = imageSize(data, type)
    if (!size || size.w < 1 || size.h < 1 || Math.max(size.w, size.h) > MAX_IMAGE_EDGE) throw fail('too_large')
    images.push(`data:${type};base64,${toBase64(data)}`)
  }
  return { images, lang: langOf(form.get('lang')) }
}

const IMAGE_DEADLINE_MS = 10_000

/** First reachable picture of the candidates (recipe data first, then the page's og:image). A too large or broken one falls through to the next, usually smaller, one. Same SSRF vetting as the page fetch. */
async function fetchRecipeImage(refs: (string | undefined)[], base: URL): Promise<ImportedRecipe['image']> {
  const seen = new Set<string>()
  const deadline = Date.now() + IMAGE_DEADLINE_MS // one budget for all candidates
  for (const ref of refs.slice(0, 6)) {
    if (!ref) continue
    try {
      const abs = new URL(ref, base).href
      if (seen.has(abs)) continue
      seen.add(abs)
      const left = deadline - Date.now()
      if (left < 500) break
      const img = await safeFetch(abs, { maxBytes: LIMITS.recipeImageBytes, timeoutMs: Math.min(6000, left), accept: 'image/*' })
      const type = sniffPageImage(img.bytes) // the declared type is not trusted
      if (!type) continue
      return { base64: toBase64(img.bytes), contentType: type }
    } catch {
      /* try the next candidate */
    }
  }
  return undefined
}

async function importUrl(env: Env, request: Request, ctx: ExecutionContext): Promise<Response> {
  await aiGuard(env, request)
  const body = await readJson(request)
  const lang = langOf(body.lang)
  if (typeof body.url !== 'string' || body.url.length > 2048) throw fail('bad_request')
  const target = checkFetchUrl(body.url.trim())
  target.hash = ''

  const cacheKey = new Request(`https://cache.meal.chaser.page/import?lang=${lang}&u=${encodeURIComponent(target.href)}`)
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default
  const hit = await cache?.match(cacheKey)
  if (hit) {
    const cached = (await hit.json()) as ImportUrlResponse
    return json(body.imageOnly === true ? ({ image: cached.recipe.image } satisfies ImportUrlImageResponse) : cached)
  }

  const page = await safeFetch(target.href, { maxBytes: HTML_MAX, timeoutMs: 8000, accept: 'text/html,application/xhtml+xml' })
  if (!HTML_TYPES.test(page.contentType)) throw fail('no_recipe')
  const html = decodeHtml(page.bytes, page.charset)

  const raw: RawRecipe | null = extractStructuredRecipe(html)
  if (body.imageOnly === true) {
    // Photo only: no AI call, no cache write.
    const image = await fetchRecipeImage([...(raw?.images ?? []), ...ogImages(html)], page.url)
    return json({ image } satisfies ImportUrlImageResponse)
  }
  let recipe: ImportedRecipe
  // Set when the tags or the picture failed: such a result is not cached, so the next import tries again.
  let complete = true
  if (raw) {
    recipe = {
      title: raw.title.slice(0, 160),
      ingredients: strings(raw.ingredients, 80),
      steps: strings(raw.steps, 60, 1500),
      tags: {},
      sourceUrl: target.href,
    }
    const servings = num(raw.servings, 1, 100)
    if (servings !== undefined) recipe.servings = Math.round(servings)
    const time = num(raw.totalTime, 1, 60 * 24 * 3)
    if (time !== undefined) recipe.totalTime = Math.round(time)
    const nutrition = coerceNutrition(raw.nutrition)
    if (nutrition) recipe.nutrition = nutrition
    const pictures = [...(raw.images ?? []), ...ogImages(html)]
    recipe.image = await fetchRecipeImage(pictures, page.url)
    if (pictures.length && !recipe.image) complete = false
    try {
      recipe.tags = await aiTags(env, recipe.title, recipe.ingredients, lang)
    } catch (e) {
      if (!(e instanceof HttpError)) throw e
    }
  } else {
    const text = visibleText(html)
    if (text.length < 200) throw fail('no_recipe')
    const ai = await aiExtractFromText(env, text, lang)
    if (!ai) throw fail('no_recipe')
    recipe = { ...ai, sourceUrl: target.href }
    const pictures = ogImages(html)
    recipe.image = await fetchRecipeImage(pictures, page.url)
    if (pictures.length && !recipe.image) complete = false
  }
  // Before the effort fallback: it must not make failed tags look complete.
  if (!Object.keys(recipe.tags).length) complete = false
  recipe.tags = withEffortFallback(recipe.tags, recipe.totalTime)

  const result: ImportUrlResponse = { recipe }
  const response = json(result)
  if (cache && complete) {
    const toCache = new Response(JSON.stringify(result), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' } })
    ctx.waitUntil(cache.put(cacheKey, toCache))
  }
  return response
}

async function importPicture(env: Env, request: Request): Promise<Response> {
  await aiGuard(env, request)
  const { images, lang } = await readImages(request, LIMITS.importImages)
  const out = await aiExtractFromImages(env, images, lang)
  if (!out) throw fail('no_recipe')
  out.recipe.tags = withEffortFallback(out.recipe.tags, out.recipe.totalTime)
  const result: ImportPictureResponse = out
  return json(result)
}

async function tags(env: Env, request: Request): Promise<Response> {
  await aiGuard(env, request)
  const body = await readJson(request)
  const title = str(body.title, 160)
  const ingredients = strings(body.ingredients, 40)
  if (!title || ingredients.length === 0) throw fail('bad_request')
  const result: TagsResponse = { tags: await aiTags(env, title, ingredients, langOf(body.lang)) }
  return json(result)
}

async function link(env: Env, request: Request): Promise<Response> {
  await aiGuard(env, request)
  const body = await readJson(request)
  const lines: { id: string; text: string }[] = []
  for (const l of Array.isArray(body.lines) ? body.lines : []) {
    const id = str((l as { id?: unknown })?.id, 100)
    const text = str((l as { text?: unknown })?.text, 200)
    if (id && text) lines.push({ id, text })
  }
  if (lines.length === 0 || lines.length > LIMITS.linkLines) throw fail('bad_request')
  const result: LinkResponse = { links: await aiLink(env, lines, langOf(body.lang)) }
  return json(result)
}

async function scan(env: Env, request: Request): Promise<Response> {
  await aiGuard(env, request)
  const { images } = await readImages(request, LIMITS.scanImages)
  const result: ScanResponse = { finds: await aiScan(env, images) }
  return json(result)
}

async function bring(env: Env, request: Request): Promise<Response> {
  await rateLimit(env.BRING_LIMITER, request)
  await verifyTurnstile(env, request)
  const body = (await readJson(request)) as Partial<BringRequest>
  const title = str(body.title, 120)
  const lines = strings(body.lines, LIMITS.bringLines, 200)
  const servings = num(body.servings, 1, 100)
  if (!title || lines.length === 0 || servings === undefined) throw fail('bad_request')
  const lang = langOf(body.lang)
  const token = await signToken(env.BRING_SIGNING_KEY, { t: title, l: lines, s: Math.round(servings), g: lang, i: Date.now() })
  const pageUrl = `${new URL(request.url).origin}/bring/${token}`
  const result: BringResponse = { pageUrl, deeplink: deeplinkFor(pageUrl, Math.round(servings)) }
  return json(result)
}

async function bringPage(env: Env, token: string): Promise<Response> {
  const res = await verifyToken(env.BRING_SIGNING_KEY, token)
  if (res.ok) return renderBringPage(res.payload, 'https://meal.chaser.page')
  // Expired pages still carry a valid signature: use their language for the message.
  const dot = token.lastIndexOf('.')
  const p = res.reason === 'expired' && dot > 0 ? await decodePayload(token.slice(0, dot)) : null
  return renderGone(p?.g ?? 'en')
}

const SECURITY_HEADERS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
  'cross-origin-opener-policy': 'same-origin',
}
const BRING_CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

/** Adds the security headers to every Worker response (/api/*, /bring/*). Static assets get theirs from public/_headers. */
function secure(res: Response, pathname: string): Response {
  const out = new Response(res.body, res)
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!out.headers.has(k)) out.headers.set(k, v)
  if (pathname.startsWith('/bring/')) {
    out.headers.set('content-security-policy', BRING_CSP)
    out.headers.set('referrer-policy', 'no-referrer')
  } else {
    out.headers.set('content-security-policy', "default-src 'none'; frame-ancestors 'none'")
  }
  return out
}

const POST_ROUTES: Record<string, (env: Env, request: Request, ctx: ExecutionContext) => Promise<Response>> = {
  '/api/import/url': importUrl,
  '/api/import/picture': importPicture,
  '/api/tags': tags,
  '/api/link': link,
  '/api/scan': scan,
  '/api/bring': bring,
}

async function route(request: Request, env: Env, ctx: ExecutionContext, pathname: string): Promise<Response> {
  if (pathname === '/api/health' && request.method === 'GET') return json({ ok: true })
  if (pathname.startsWith('/bring/') && (request.method === 'GET' || request.method === 'HEAD')) {
    return await bringPage(env, pathname.slice('/bring/'.length))
  }
  const handler = POST_ROUTES[pathname]
  if (handler) {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } })
    return await handler(env, request, ctx)
  }
  return json({ error: 'not_found' }, 404)
}

export default Sentry.withSentry((env: Env) => sentryOptions(env), {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url)
    let res: Response
    try {
      res = await route(request, env, ctx, pathname)
    } catch (e) {
      if (e instanceof HttpError) {
        // The operator needs to know when the free daily AI allocation runs out. Code only, no user data.
        if (e.code === 'ai_quota_exhausted') Sentry.captureMessage(e.code, { level: 'warning', tags: { code: e.code } })
        res = errorResponse(e.code)
      }
      else {
        // Never log request bodies, photos or messages; only the error class. The client sees a generic 500 (it maps to "network").
        console.error('unhandled', e instanceof Error ? e.name : 'error')
        Sentry.captureException(e)
        res = json({ error: 'server_error' }, 500)
      }
    }
    return secure(res, pathname)
  },
} satisfies ExportedHandler<Env>)
