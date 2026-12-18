// Bring! export (spec §8): a signed, self-contained, stateless page address.
// URL = <origin>/bring/<payload>.<sig>. payload = base64url(deflate-raw(JSON)); sig = first 16 bytes of HMAC-SHA256(key, payload), base64url.
import type { Lang } from '../src/api/contract'
import { LIMITS } from '../src/api/contract'

export interface BringPayload {
  /** title */ t: string
  /** ingredient lines */ l: string[]
  /** servings */ s: number
  /** language */ g: Lang
  /** issuedAt, epoch ms */ i: number
}

const SIG_BYTES = 16
const enc = new TextEncoder()

export function b64urlEncode(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlDecode(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('bad base64url')
  const s = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4)
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, maxOut = Infinity): Promise<Uint8Array> {
  const writer = stream.writable.getWriter()
  void writer.write(bytes as BufferSource).then(() => writer.close()).catch(() => {})
  const reader = stream.readable.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxOut) { await reader.cancel(); throw new Error('too large') }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let off = 0
  for (const c of chunks) { out.set(c, off); off += c.byteLength }
  return out
}

async function hmac(key: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
}

async function sign(key: string, payload: string): Promise<string> {
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await hmac(key), enc.encode(payload)))
  return b64urlEncode(mac.subarray(0, SIG_BYTES))
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function encodePayload(p: BringPayload): Promise<string> {
  return b64urlEncode(await pipe(enc.encode(JSON.stringify(p)), new CompressionStream('deflate-raw')))
}

export async function decodePayload(payload: string): Promise<BringPayload | null> {
  try {
    const raw = await pipe(b64urlDecode(payload), new DecompressionStream('deflate-raw'), 64 * 1024)
    const p = JSON.parse(new TextDecoder().decode(raw)) as Partial<BringPayload>
    if (
      typeof p.t !== 'string' || !Array.isArray(p.l) || !p.l.every((x) => typeof x === 'string') ||
      typeof p.s !== 'number' || (p.g !== 'en' && p.g !== 'de') || typeof p.i !== 'number'
    ) return null
    return p as BringPayload
  } catch {
    return null
  }
}

/** `<payload>.<sig>` token for a page address. */
export async function signToken(key: string, p: BringPayload): Promise<string> {
  const payload = await encodePayload(p)
  return `${payload}.${await sign(key, payload)}`
}

export type VerifyResult = { ok: true; payload: BringPayload } | { ok: false; reason: 'malformed' | 'bad_signature' | 'expired' }

export async function verifyToken(key: string, token: string, now = Date.now()): Promise<VerifyResult> {
  const dot = token.lastIndexOf('.')
  if (dot < 1 || token.length > 16 * 1024) return { ok: false, reason: 'malformed' }
  const payload = token.slice(0, dot)
  if (!safeEqual(token.slice(dot + 1), await sign(key, payload))) return { ok: false, reason: 'bad_signature' }
  const p = await decodePayload(payload)
  if (!p) return { ok: false, reason: 'malformed' }
  if (now - p.i > LIMITS.bringTtlMs || p.i - now > 5 * 60 * 1000) return { ok: false, reason: 'expired' }
  return { ok: true, payload: p }
}

export function deeplinkFor(pageUrl: string, servings: number): string {
  return `https://api.getbring.com/rest/bringrecipes/deeplink?url=${encodeURIComponent(pageUrl)}&source=web&baseQuantity=${servings}&requestedQuantity=${servings}`
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const COPY: Record<Lang, { items: string; author: string; expiredTitle: string; expired: string; back: string; servings: string }> = {
  en: { items: 'Shopping list', author: 'Meal Chaser', expiredTitle: 'Link expired', expired: 'This shopping list link has expired. Send the list from Meal Chaser again.', back: 'Open Meal Chaser', servings: 'servings' },
  de: { items: 'Einkaufsliste', author: 'Meal Chaser', expiredTitle: 'Link abgelaufen', expired: 'Dieser Einkaufslisten-Link ist abgelaufen. Sende die Liste erneut aus Meal Chaser.', back: 'Meal Chaser öffnen', servings: 'Portionen' },
}

const PAGE_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'x-robots-tag': 'noindex, nofollow',
  'cache-control': 'private, no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  // The page is inert: no script runs (the JSON-LD block is data), no subresources, no framing.
  'content-security-policy': "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
}

export function renderBringPage(p: BringPayload, origin: string): Response {
  const c = COPY[p.g]
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: p.t,
    author: { '@type': 'Organization', name: c.author },
    image: [`${origin}/pwa-512x512.png`],
    recipeYield: String(p.s),
    recipeIngredient: p.l,
    recipeInstructions: [{ '@type': 'HowToStep', text: c.items }],
  }
  const ldText = JSON.stringify(ld).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
  const html = `<!doctype html>
<html lang="${p.g}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(p.t)}</title>
<script type="application/ld+json">${ldText}</script></head>
<body><h1>${esc(p.t)}</h1><p>${p.s} ${c.servings}</p><h2>${c.items}</h2><ul>${p.l.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></body></html>`
  return new Response(html, { status: 200, headers: PAGE_HEADERS })
}

export function renderGone(lang: Lang = 'en'): Response {
  const c = COPY[lang]
  return new Response(
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>${c.expiredTitle}</title></head><body><h1>${c.expiredTitle}</h1><p>${c.expired}</p><p><a href="/">${c.back}</a></p></body></html>`,
    { status: 410, headers: PAGE_HEADERS },
  )
}
