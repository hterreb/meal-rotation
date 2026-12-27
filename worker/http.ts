// Small HTTP helpers: JSON responses, typed API errors, SSRF-safe fetch with timeout and size cap.
import type { ApiErrorCode } from '../src/api/contract'

export class HttpError extends Error {
  constructor(public code: ApiErrorCode, public status: number) {
    super(code)
  }
}

export const STATUS: Record<ApiErrorCode, number> = {
  turnstile_failed: 403,
  rate_limited: 429,
  ai_quota_exhausted: 503,
  ai_busy: 503,
  ai_failed: 502,
  fetch_failed: 502,
  no_recipe: 422,
  bad_request: 400,
  too_large: 413,
}

export const fail = (code: ApiErrorCode): HttpError => new HttpError(code, STATUS[code])

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  })

export const errorResponse = (code: ApiErrorCode): Response => json({ error: code }, STATUS[code])

/** True for hosts the Worker must never fetch: loopback, private, link-local, internal names, IPv4 literals in odd forms, all IPv6 literals. */
export function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, '')
  if (!h) return true
  // Every IPv6 literal is refused (mapped, compatible, 6to4, NAT64, ULA, link-local all hide private IPv4). Real recipe sites use names.
  if (h.startsWith('[') || h.includes(':')) return true
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.lan') || h.endsWith('.home.arpa')) return true
  if (/^[0-9.]+$/.test(h) || /^0x[0-9a-f]+$/i.test(h)) return isBlockedIPv4(h)
  // A bare name without a dot is not a public host.
  if (!h.includes('.')) return true
  // Hex or octal pieces inside a dotted name, e.g. 0x7f.1
  if (h.split('.').every((p) => /^(0x[0-9a-f]+|[0-9]+)$/i.test(p))) return isBlockedIPv4(h)
  return false
}

function isBlockedIPv4(h: string): boolean {
  const parts = h.split('.')
  if (parts.length > 4) return true
  const nums = parts.map((p) => (/^0x/i.test(p) ? parseInt(p, 16) : /^0\d/.test(p) ? parseInt(p, 8) : /^\d+$/.test(p) ? parseInt(p, 10) : NaN))
  if (nums.some((n) => Number.isNaN(n))) return true
  // Expand shorthand forms (a.b -> a.0.0.b, single number = 32 bit).
  let value = 0
  for (let i = 0; i < nums.length - 1; i++) {
    if (nums[i] > 255) return true
    value = value * 256 + nums[i]
  }
  const rest = 4 - (nums.length - 1)
  if (nums[nums.length - 1] >= 256 ** rest) return true
  value = value * 256 ** rest + nums[nums.length - 1]
  const [a, b] = [Math.floor(value / 2 ** 24) % 256, Math.floor(value / 2 ** 16) % 256]
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19))
  )
}

/** Parses and vets a user-supplied URL; throws bad_request when it must not be fetched. */
export function checkFetchUrl(raw: string): URL {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    throw fail('bad_request')
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw fail('bad_request')
  if (u.username || u.password) throw fail('bad_request')
  if (u.port && u.port !== '80' && u.port !== '443') throw fail('bad_request')
  if (isBlockedHost(u.hostname)) throw fail('bad_request')
  return u
}

/** Reads a request body with a hard byte cap, also when content-length is missing or a lie (chunked). Throws too_large. */
export async function readBodyCapped(request: Request, maxBytes: number): Promise<Uint8Array> {
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) throw fail('too_large')
  try {
    return await readCapped(request, maxBytes)
  } catch (e) {
    throw e instanceof HttpError ? e : fail('bad_request')
  }
}

const UA = 'Mozilla/5.0 (compatible; MealChaser/1.0; +https://meal.chaser.page)'

async function readCapped(res: Request | Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(res.headers.get('content-length') ?? 0)
  if (declared > maxBytes) throw fail('too_large')
  if (!res.body) return new Uint8Array()
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw fail('too_large')
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let off = 0
  for (const c of chunks) { out.set(c, off); off += c.byteLength }
  return out
}

export interface Fetched {
  url: URL
  contentType: string
  /** The `charset` parameter of the Content-Type header, when there is one. */
  charset?: string
  bytes: Uint8Array
}

/** GET with timeout, size cap, manual redirects (each hop vetted). Throws fetch_failed / too_large. */
export async function safeFetch(
  rawUrl: string,
  opts: { maxBytes: number; timeoutMs: number; accept: string; fetchImpl?: typeof fetch },
): Promise<Fetched> {
  const doFetch = opts.fetchImpl ?? fetch
  let url = checkFetchUrl(rawUrl)
  const signal = AbortSignal.timeout(opts.timeoutMs)
  try {
    for (let hop = 0; hop < 5; hop++) {
      const res = await doFetch(url.href, {
        redirect: 'manual',
        signal,
        headers: { 'user-agent': UA, accept: opts.accept, 'accept-language': 'en,de;q=0.8' },
      })
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location')
        if (!loc) throw fail('fetch_failed')
        url = checkFetchUrl(new URL(loc, url).href)
        continue
      }
      if (!res.ok) throw fail('fetch_failed')
      const bytes = await readCapped(res, opts.maxBytes)
      const type = res.headers.get('content-type') ?? ''
      return { url, contentType: type.split(';')[0].trim().toLowerCase(), charset: /;\s*charset\s*=\s*["']?([\w.:-]+)/i.exec(type)?.[1], bytes }
    }
  } catch (e) {
    if (e instanceof HttpError) {
      // A blocked redirect target is the remote's doing, not a bad request from the user.
      throw e.code === 'bad_request' ? fail('fetch_failed') : e
    }
    throw fail('fetch_failed')
  }
  throw fail('fetch_failed')
}

export function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
