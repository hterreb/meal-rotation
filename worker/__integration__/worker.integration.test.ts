// Integration tests for the Worker: real Request -> worker.fetch -> routing, guards, extraction, signing, response headers.
// Only the edges are faked: the AI binding, the rate limiters, Turnstile siteverify and outbound fetch (recipe pages).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import worker from '../index'
import type { Env } from '../env'
import { signToken } from '../bring'
import { TURNSTILE_HEADER, type ImportedRecipe } from '../../src/api/contract'
import { jpegHeader, pngHeader, webpHeader } from '../imageFixtures'

const HOST = 'https://meal.chaser.page'
const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext
const KEY = 'integration-test-signing-key'

const page = (body: string) =>
  `<html><head><title>x</title><script type="application/ld+json">${body}</script></head><body><p>Recipe page</p></body></html>`
const RECIPE_LD = {
  '@context': 'https://schema.org',
  '@type': 'Recipe',
  name: 'Lemon Pasta',
  recipeIngredient: ['200 g spaghetti', '1 lemon', '2 tbsp olive oil'],
  recipeInstructions: [{ '@type': 'HowToStep', text: 'Boil the pasta.' }, { '@type': 'HowToStep', text: 'Toss with lemon.' }],
  recipeYield: '2 servings',
  totalTime: 'PT25M',
}
const PROSE_PAGE = `<html><body><article>${'Grandma made this stew every Sunday with beef and carrots and a lot of patience. '.repeat(6)}</article></body></html>`

type FetchRoute = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined
let outbound: FetchRoute
let siteverify: { success: boolean; hostname?: string; action?: string }
let fetchCalls: string[]

function stubFetch() {
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    fetchCalls.push(url)
    if (url.startsWith('https://challenges.cloudflare.com/turnstile/v0/siteverify')) return Response.json(siteverify)
    const r = await outbound(url, init)
    if (r) return r
    return new Response('not mocked', { status: 599 })
  })
}

function makeEnv(over: Partial<Record<keyof Env, unknown>> = {}) {
  const ai = { run: vi.fn(async () => ({ response: JSON.stringify({ dishType: 'pasta', effort: 'quick' }) })) }
  const env = {
    AI: ai,
    AI_LIMITER: { limit: async () => ({ success: true }) },
    BRING_LIMITER: { limit: async () => ({ success: true }) },
    TURNSTILE_SECRET: 'secret',
    BRING_SIGNING_KEY: KEY,
    ...over,
  } as unknown as Env
  return { env, ai }
}

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${HOST}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', [TURNSTILE_HEADER]: 'tok', 'cf-connecting-ip': '1.2.3.4', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

beforeEach(() => {
  fetchCalls = []
  siteverify = { success: true, hostname: 'meal.chaser.page', action: 'ai' }
  outbound = () => undefined
  stubFetch()
})
afterEach(() => vi.unstubAllGlobals())

describe('POST /api/import/url', () => {
  it('imports a page with JSON-LD, adds AI tags, fetches the image and sets security headers', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5])
    outbound = (url) => {
      if (url === 'https://recipes.example.com/lemon-pasta') return new Response(page(JSON.stringify({ ...RECIPE_LD, image: '/lemon.png' })), { headers: { 'content-type': 'text/html; charset=utf-8' } })
      if (url === 'https://recipes.example.com/lemon.png') return new Response(png, { headers: { 'content-type': 'image/png' } })
    }
    const { env, ai } = makeEnv()
    const res = await worker.fetch(post('/api/import/url', { url: 'https://recipes.example.com/lemon-pasta', lang: 'en' }), env, ctx)
    expect(res.status).toBe(200)
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    const { recipe } = (await res.json()) as { recipe: ImportedRecipe }
    expect(recipe).toMatchObject({
      title: 'Lemon Pasta',
      servings: 2,
      totalTime: 25,
      ingredients: ['200 g spaghetti', '1 lemon', '2 tbsp olive oil'],
      steps: ['Boil the pasta.', 'Toss with lemon.'],
      sourceUrl: 'https://recipes.example.com/lemon-pasta',
    })
    expect(recipe.tags).toMatchObject({ dishType: 'pasta', effort: 'quick' })
    expect(recipe.image?.contentType).toBe('image/png')
    expect(atob(recipe.image!.base64).length).toBe(png.length)
    expect(ai.run).toHaveBeenCalledTimes(1) // tags only; the recipe itself came from JSON-LD
  })

  it('imageOnly returns just the page photo, skips non-images, and never calls the AI', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5])
    outbound = (url) => {
      if (url === 'https://recipes.example.com/lemon-pasta') return new Response(page(JSON.stringify({ ...RECIPE_LD, image: ['/fake.png', '/lemon.png'] })), { headers: { 'content-type': 'text/html' } })
      if (url === 'https://recipes.example.com/fake.png') return new Response('<html>nope</html>', { headers: { 'content-type': 'image/png' } })
      if (url === 'https://recipes.example.com/lemon.png') return new Response(png, { headers: { 'content-type': 'image/png' } })
    }
    const { env, ai } = makeEnv()
    const res = await worker.fetch(post('/api/import/url', { url: 'https://recipes.example.com/lemon-pasta', lang: 'en', imageOnly: true }), env, ctx)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { recipe?: unknown; image?: { contentType: string; base64: string } }
    expect(body.recipe).toBeUndefined()
    expect(body.image?.contentType).toBe('image/png')
    expect(atob(body.image!.base64).length).toBe(png.length)
    expect(ai.run).not.toHaveBeenCalled()
  })

  it('falls back to the AI when the page has no structured recipe', async () => {
    outbound = (url) => (url === 'https://blog.example.com/stew' ? new Response(PROSE_PAGE, { headers: { 'content-type': 'text/html' } }) : undefined)
    const { env, ai } = makeEnv()
    ai.run.mockResolvedValue({
      response: JSON.stringify({ isRecipe: true, title: 'Sunday Stew', servings: 4, totalTimeMinutes: 120, ingredients: ['500 g beef', '3 carrots'], steps: ['Simmer for two hours.'], tags: { effort: 'slow' } }),
    } as never)
    const res = await worker.fetch(post('/api/import/url', { url: 'https://blog.example.com/stew', lang: 'en' }), env, ctx)
    expect(res.status).toBe(200)
    const { recipe } = (await res.json()) as { recipe: ImportedRecipe }
    expect(recipe.title).toBe('Sunday Stew')
    expect(recipe.ingredients).toEqual(['500 g beef', '3 carrots'])
    expect(recipe.sourceUrl).toBe('https://blog.example.com/stew')
    expect(recipe.tags.effort).toBe('slow')
    expect(ai.run).toHaveBeenCalledTimes(1)
  })

  it('answers no_recipe (422) when the AI says the page holds no recipe', async () => {
    outbound = () => new Response(PROSE_PAGE, { headers: { 'content-type': 'text/html' } })
    const { env, ai } = makeEnv()
    ai.run.mockResolvedValue({ response: JSON.stringify({ isRecipe: false }) } as never)
    const res = await worker.fetch(post('/api/import/url', { url: 'https://blog.example.com/news' }), env, ctx)
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: 'no_recipe' })
  })

  it('maps a quota error from the AI to ai_quota_exhausted (503)', async () => {
    outbound = () => new Response(PROSE_PAGE, { headers: { 'content-type': 'text/html' } })
    const { env, ai } = makeEnv()
    ai.run.mockRejectedValue(new Error('4006: you have used up your daily free allocation of 10,000 neurons'))
    const res = await worker.fetch(post('/api/import/url', { url: 'https://blog.example.com/stew' }), env, ctx)
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'ai_quota_exhausted' })
  })

  it('maps any other AI error to ai_failed (502) without leaking the message', async () => {
    outbound = () => new Response(PROSE_PAGE, { headers: { 'content-type': 'text/html' } })
    const { env, ai } = makeEnv()
    ai.run.mockRejectedValue(new Error('internal model failure at node 17'))
    const res = await worker.fetch(post('/api/import/url', { url: 'https://blog.example.com/stew' }), env, ctx)
    expect(res.status).toBe(502)
    const text = await res.text()
    expect(JSON.parse(text)).toEqual({ error: 'ai_failed' })
    expect(text).not.toContain('node 17')
  })

  it('still imports when only the tag AI call fails (JSON-LD page)', async () => {
    outbound = () => new Response(page(JSON.stringify(RECIPE_LD)), { headers: { 'content-type': 'text/html' } })
    const { env, ai } = makeEnv()
    ai.run.mockRejectedValue(new Error('boom'))
    const res = await worker.fetch(post('/api/import/url', { url: 'https://recipes.example.com/x' }), env, ctx)
    expect(res.status).toBe(200)
    expect(((await res.json()) as { recipe: ImportedRecipe }).recipe.title).toBe('Lemon Pasta')
  })

  it('reads a Latin-1 page: header charset and named entities', async () => {
    const html = page(JSON.stringify({ ...RECIPE_LD, name: 'M&ouml;hrensuppe', recipeIngredient: ['3 Möhren', '&frac12; TL Salz'] }))
    outbound = () => new Response(Uint8Array.from(html, (c) => c.charCodeAt(0)), { headers: { 'content-type': 'text/html; charset=ISO-8859-1' } })
    const { env } = makeEnv()
    const res = await worker.fetch(post('/api/import/url', { url: 'https://recipes.example.com/x', lang: 'de' }), env, ctx)
    const { recipe } = (await res.json()) as { recipe: ImportedRecipe }
    expect(recipe.title).toBe('Möhrensuppe')
    expect(recipe.ingredients).toEqual(['3 Möhren', '½ TL Salz'])
  })

  it('caches complete results only: not when the tags or the picture failed (N26)', async () => {
    const put = vi.fn(async () => {})
    vi.stubGlobal('caches', { default: { match: async () => undefined, put } })
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5])
    let pictureUp = true
    outbound = (url) => {
      if (url.endsWith('/lemon.png')) return pictureUp ? new Response(png) : new Response('down', { status: 500 })
      return new Response(page(JSON.stringify({ ...RECIPE_LD, image: '/lemon.png' })), { headers: { 'content-type': 'text/html' } })
    }
    const { env, ai } = makeEnv()
    const run = () => worker.fetch(post('/api/import/url', { url: 'https://recipes.example.com/x' }), env, ctx)

    ai.run.mockRejectedValueOnce(new Error('3040: capacity temporarily exceeded'))
    expect((await run()).status).toBe(200)
    pictureUp = false
    expect((await run()).status).toBe(200)
    expect(put).not.toHaveBeenCalled()
    pictureUp = true
    await run()
    expect(put).toHaveBeenCalledTimes(1)
  })

  it('refuses private targets before any outbound fetch (SSRF)', async () => {
    const { env } = makeEnv()
    const res = await worker.fetch(post('/api/import/url', { url: 'http://169.254.169.254/latest/meta-data' }), env, ctx)
    expect(res.status).toBe(400)
    expect(fetchCalls.filter((u) => !u.includes('siteverify'))).toEqual([])
  })
})

describe('guards', () => {
  it('returns 403 turnstile_failed without the Turnstile header and never calls the AI', async () => {
    const { env, ai } = makeEnv()
    const req = new Request(`${HOST}/api/tags`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'a', ingredients: ['b'] }) })
    const res = await worker.fetch(req, env, ctx)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'turnstile_failed' })
    expect(ai.run).not.toHaveBeenCalled()
  })

  it('returns 403 when siteverify rejects the token', async () => {
    siteverify = { success: false }
    const { env, ai } = makeEnv()
    const res = await worker.fetch(post('/api/tags', { title: 'a', ingredients: ['b'] }), env, ctx)
    expect(res.status).toBe(403)
    expect(ai.run).not.toHaveBeenCalled()
  })

  it('returns 429 rate_limited when the AI limiter says no, keyed by client IP', async () => {
    const limit = vi.fn(async () => ({ success: false }))
    const { env, ai } = makeEnv({ AI_LIMITER: { limit } })
    const res = await worker.fetch(post('/api/tags', { title: 'a', ingredients: ['b'] }), env, ctx)
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: 'rate_limited' })
    expect(limit).toHaveBeenCalledWith({ key: '1.2.3.4' })
    expect(ai.run).not.toHaveBeenCalled()
  })

  it('rejects an oversized JSON body with 413 too_large', async () => {
    const { env } = makeEnv()
    const res = await worker.fetch(post('/api/tags', { title: 'a', ingredients: ['x'.repeat(300_000)] }), env, ctx)
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ error: 'too_large' })
  })

  it('rejects a body that lies about its size (no content-length)', async () => {
    const { env } = makeEnv()
    const big = new TextEncoder().encode(JSON.stringify({ title: 'a', ingredients: ['x'.repeat(300_000)] }))
    const stream = new ReadableStream({ start(c) { c.enqueue(big); c.close() } })
    const req = new Request(`${HOST}/api/tags`, {
      method: 'POST', headers: { 'content-type': 'application/json', [TURNSTILE_HEADER]: 'tok' }, body: stream, duplex: 'half',
    } as RequestInit)
    expect((await worker.fetch(req, env, ctx)).status).toBe(413)
  })

  it('rejects a non-JSON content type with 400 bad_request', async () => {
    const { env } = makeEnv()
    const res = await worker.fetch(post('/api/tags', 'title=a', { 'content-type': 'application/x-www-form-urlencoded' }), env, ctx)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'bad_request' })
  })

  it('answers 405 for GET on a POST route and 404 for unknown paths', async () => {
    const { env } = makeEnv()
    expect((await worker.fetch(new Request(`${HOST}/api/tags`), env, ctx)).status).toBe(405)
    expect((await worker.fetch(new Request(`${HOST}/api/nope`), env, ctx)).status).toBe(404)
    const health = await worker.fetch(new Request(`${HOST}/api/health`), env, ctx)
    expect(await health.json()).toEqual({ ok: true })
  })

  it('rejects an oversized multipart upload on /api/scan with 413', async () => {
    const { env, ai } = makeEnv()
    const fd = new FormData()
    fd.append('images', new File([new Uint8Array(13 * 1024 * 1024)], 'a.jpg', { type: 'image/jpeg' }))
    const req = new Request(`${HOST}/api/scan`, { method: 'POST', headers: { [TURNSTILE_HEADER]: 'tok' }, body: fd })
    const res = await worker.fetch(req, env, ctx)
    expect(res.status).toBe(413)
    expect(ai.run).not.toHaveBeenCalled()
  })
})

describe('upload pixel cap (client MAX_SIDE 1600)', () => {
  const upload = (path: string, bytes: Uint8Array, type = 'image/jpeg') => {
    const fd = new FormData()
    fd.append('images', new File([bytes], 'a', { type }))
    return new Request(`${HOST}${path}`, { method: 'POST', headers: { [TURNSTILE_HEADER]: 'tok' }, body: fd })
  }
  const pad = (h: Uint8Array) => Uint8Array.from([...h, ...new Uint8Array(64)])
  for (const path of ['/api/scan', '/api/import/picture']) {
    it(`${path} accepts a 1600 px image and rejects 1601 px with too_large`, async () => {
      const { env, ai } = makeEnv()
      const ok = await worker.fetch(upload(path, pad(jpegHeader(1600, 1200))), env, ctx)
      expect(await ok.json()).not.toEqual({ error: 'too_large' })
      expect(ai.run).toHaveBeenCalled()
      ai.run.mockClear()
      for (const [bytes, type] of [[jpegHeader(1601, 100), 'image/jpeg'], [jpegHeader(100, 1601, 0xc2), 'image/jpeg'], [pngHeader(1601, 10), 'image/png'], [webpHeader('VP8X', 10, 1601), 'image/webp']] as const) {
        const res = await worker.fetch(upload(path, pad(bytes), type), env, ctx)
        expect(res.status).toBe(413)
        expect(await res.json()).toEqual({ error: 'too_large' })
      }
      expect(ai.run).not.toHaveBeenCalled()
    })
    it(`${path} rejects an image whose size cannot be read (fail closed)`, async () => {
      const { env, ai } = makeEnv()
      const res = await worker.fetch(upload(path, Uint8Array.from([0xff, 0xd8, 0xff, ...new Uint8Array(40)])), env, ctx)
      expect(await res.json()).toEqual({ error: 'too_large' })
      expect(ai.run).not.toHaveBeenCalled()
    })
  }
})

describe('/api/bring and /bring/<token>', () => {
  const BRING = { title: 'Week of 14 December', lines: ['Spinach (300 g)', 'Onions (3)', 'Olive oil (3 tbsp)'], servings: 1, lang: 'en' }

  it('signs a page whose HTML carries the lines as schema.org Recipe JSON-LD, and returns a Bring! deeplink', async () => {
    const { env } = makeEnv()
    const res = await worker.fetch(post('/api/bring', BRING), env, ctx)
    expect(res.status).toBe(200)
    const { pageUrl, deeplink } = (await res.json()) as { pageUrl: string; deeplink: string }
    expect(pageUrl.startsWith(`${HOST}/bring/`)).toBe(true)
    expect(deeplink).toContain('api.getbring.com')
    expect(deeplink).toContain(encodeURIComponent(pageUrl))
    expect(fetchCalls).toHaveLength(1) // the Turnstile siteverify call

    const pageRes = await worker.fetch(new Request(pageUrl), env, ctx)
    expect(pageRes.status).toBe(200)
    expect(pageRes.headers.get('content-security-policy')).toContain("default-src 'none'")
    const html = await pageRes.text()
    const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1])
    expect(ld['@type']).toBe('Recipe')
    expect(ld.name).toBe(BRING.title)
    expect(ld.recipeIngredient).toEqual(BRING.lines)
    expect(ld.recipeYield).toMatch(/1/)
  })

  it('answers 403 turnstile_failed without a token or with a failing siteverify', async () => {
    const { env } = makeEnv()
    const none = await worker.fetch(post('/api/bring', BRING, { [TURNSTILE_HEADER]: '' }), env, ctx)
    expect(none.status).toBe(403)
    expect(await none.json()).toEqual({ error: 'turnstile_failed' })
    siteverify = { success: false }
    expect((await worker.fetch(post('/api/bring', BRING), env, ctx)).status).toBe(403)
  })

  it('answers 410 for a tampered signature, a tampered payload and a token signed with another key', async () => {
    const { env } = makeEnv()
    const res = await worker.fetch(post('/api/bring', BRING), env, ctx)
    const { pageUrl } = (await res.json()) as { pageUrl: string }
    const token = pageUrl.split('/bring/')[1]
    const [payload, sig] = token.split('.')
    const flip = (s: string) => s.slice(0, -2) + (s.endsWith('AA') ? 'BB' : 'AA')
    const forged = await signToken('another-key', { t: 'x', l: ['y'], s: 1, g: 'en', i: Date.now() })
    for (const bad of [`${payload}.${flip(sig)}`, `${flip(payload)}.${sig}`, forged, 'garbage']) {
      const r = await worker.fetch(new Request(`${HOST}/bring/${bad}`), env, ctx)
      expect(r.status, bad).toBe(410)
    }
  })

  it('answers 410 once the page is older than its lifetime', async () => {
    const { env } = makeEnv()
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const res = await worker.fetch(post('/api/bring', BRING), env, ctx)
      const { pageUrl } = (await res.json()) as { pageUrl: string }
      expect((await worker.fetch(new Request(pageUrl), env, ctx)).status).toBe(200)
      vi.setSystemTime(Date.now() + 61 * 60 * 1000)
      expect((await worker.fetch(new Request(pageUrl), env, ctx)).status).toBe(410)
    } finally {
      vi.useRealTimers()
    }
  })

  it('validates the request: no lines -> 400; rate limited -> 429', async () => {
    const { env } = makeEnv()
    expect((await worker.fetch(post('/api/bring', { ...BRING, lines: [] }), env, ctx)).status).toBe(400)
    const { env: limited } = makeEnv({ BRING_LIMITER: { limit: async () => ({ success: false }) } })
    expect((await worker.fetch(post('/api/bring', BRING), limited, ctx)).status).toBe(429)
  })

  it('rejects an oversized /api/bring body with 413', async () => {
    const { env } = makeEnv()
    const res = await worker.fetch(post('/api/bring', { ...BRING, lines: ['x'.repeat(300_000)] }), env, ctx)
    expect(res.status).toBe(413)
  })
})

describe('/api/link and /api/tags', () => {
  it('links ingredient lines to catalog ids and drops ids the model invented', async () => {
    const { env, ai } = makeEnv()
    ai.run.mockResolvedValue({
      response: JSON.stringify({ links: [{ id: 'a', itemId: 'onion', confidence: 0.9 }, { id: 'b', itemId: 'not_in_catalog', confidence: 0.9 }] }),
    } as never)
    const res = await worker.fetch(post('/api/link', { lines: [{ id: 'a', text: 'Zwiebeln' }, { id: 'b', text: 'xyz' }], lang: 'de' }), env, ctx)
    expect(res.status).toBe(200)
    const { links } = (await res.json()) as { links: { id: string; itemId: string | null }[] }
    expect(links.find((l) => l.id === 'a')?.itemId).toBe('onion')
    expect(links.find((l) => l.id === 'b')?.itemId ?? null).toBeNull()
  })
})
