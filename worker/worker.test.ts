import { describe, expect, it, vi } from 'vitest'
import { signToken, verifyToken, encodePayload, decodePayload, deeplinkFor, renderBringPage, renderGone } from './bring'
import { coerceNutrition, coerceFinds, coerceLinks, coerceLowConfidence, coerceRecipe, coerceTags, confidence, heuristicTags } from './coerce'
import { extractStructuredRecipe, ogImages, parseDurationMinutes, visibleText } from './extract'
import { checkFetchUrl, isBlockedHost, readBodyCapped, safeFetch } from './http'
import { mapAiError, parseModelJson } from './ai'
import worker, { imageSize, sniffImage } from './index'
import { ascii, jpegHeader, pngHeader, riff, webpHeader } from './imageFixtures'

const ld = (o: unknown) => `<html><head><script type="application/ld+json">${JSON.stringify(o)}</script></head><body></body></html>`

describe('recipe photo references', () => {
  const base = { '@type': 'Recipe', name: 'Soup', recipeIngredient: ['1 onion'] }
  it('reads image as string, array, ImageObject (url / contentUrl) and relative paths', () => {
    expect(extractStructuredRecipe(ld({ ...base, image: 'https://x.test/a.jpg' }))?.images).toEqual(['https://x.test/a.jpg'])
    expect(extractStructuredRecipe(ld({ ...base, image: ['/b.jpg', 'https://x.test/c.jpg'] }))?.images).toEqual(['/b.jpg', 'https://x.test/c.jpg'])
    expect(extractStructuredRecipe(ld({ ...base, image: { '@type': 'ImageObject', contentUrl: 'd.jpg' } }))?.images).toEqual(['d.jpg'])
    expect(extractStructuredRecipe(ld({ ...base, image: [{ url: 'https://x.test/e.jpg' }, 'https://x.test/f.jpg'] }))?.image).toBe('https://x.test/e.jpg')
  })
  it('collects og:image in either attribute order, then twitter:image', () => {
    const html = '<meta content="https://x.test/o.jpg" property="og:image"><meta name="twitter:image" content="/t.jpg"><meta property="og:image" content="https://x.test/o.jpg">'
    expect(ogImages(html)).toEqual(['https://x.test/o.jpg', '/t.jpg'])
    expect(ogImages('<html></html>')).toEqual([])
  })
})

describe('JSON-LD extraction', () => {
  const recipe = {
    '@type': 'Recipe', name: 'Tomato &amp; Basil Soup', recipeIngredient: ['2 tbsp olive oil', '800 g tomatoes'],
    recipeInstructions: [{ '@type': 'HowToStep', text: 'Fry.' }, { '@type': 'HowToSection', itemListElement: [{ '@type': 'HowToStep', text: 'Simmer.' }] }],
    recipeYield: ['4', '4 servings'], totalTime: 'PT1H15M', image: { '@type': 'ImageObject', url: 'https://x.test/a.jpg' },
  }
  it('reads a plain Recipe', () => {
    const r = extractStructuredRecipe(ld(recipe))!
    expect(r.title).toBe('Tomato & Basil Soup')
    expect(r.ingredients).toHaveLength(2)
    expect(r.steps).toEqual(['Fry.', 'Simmer.'])
    expect(r.servings).toBe(4)
    expect(r.totalTime).toBe(75)
    expect(r.image).toBe('https://x.test/a.jpg')
  })
  it('finds a Recipe inside @graph and in arrays and typed arrays', () => {
    const graph = ld({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebSite' }, { ...recipe, '@type': ['Recipe', 'Thing'] }] })
    expect(extractStructuredRecipe(graph)?.title).toContain('Soup')
    expect(extractStructuredRecipe(ld([{ '@type': 'Person' }, recipe]))?.ingredients).toHaveLength(2)
  })
  it('reads stated nutrition: kJ-free kcal, sodium in mg to salt, serving size', () => {
    const r = extractStructuredRecipe(ld({ ...recipe, nutrition: { '@type': 'NutritionInformation', calories: '480 kcal', fatContent: '18 g', saturatedFatContent: '4,5 g', carbohydrateContent: '60 g', sugarContent: '9 g', fiberContent: '7 g', proteinContent: '20 g', sodiumContent: '800 mg', servingSize: '350 g' } }))!
    expect(r.nutrition).toEqual({ energyKcal: 480, fat: 18, saturates: 4.5, carbohydrate: 60, sugars: 9, fibre: 7, protein: 20, salt: 2, servingWeight: 350 })
  })
  it('converts kJ to kcal and prefers saltContent', () => {
    const r = extractStructuredRecipe(ld({ ...recipe, nutrition: { calories: '2008 kJ', fatContent: '10', saturatedFatContent: '2 g', sugarContent: '5 g', saltContent: '1.2 g', sodiumContent: '9 g' } }))!
    expect(r.nutrition?.energyKcal).toBeCloseTo(480, 0)
    expect(r.nutrition?.salt).toBe(1.2)
  })
  it('drops nutrition with a missing or implausible value', () => {
    const base = { calories: '480 kcal', fatContent: '18 g', saturatedFatContent: '4 g', sugarContent: '9 g', sodiumContent: '800 mg' }
    expect(extractStructuredRecipe(ld({ ...recipe, nutrition: base }))!.nutrition).toBeDefined()
    expect(extractStructuredRecipe(ld({ ...recipe, nutrition: { ...base, sugarContent: undefined } }))!.nutrition).toBeUndefined()
    expect(extractStructuredRecipe(ld({ ...recipe, nutrition: { ...base, calories: '6000 kcal' } }))!.nutrition).toBeUndefined()
    expect(extractStructuredRecipe(ld({ ...recipe, nutrition: { ...base, fatContent: '-3 g' } }))!.nutrition).toBeUndefined()
  })
  it('coerceNutrition keeps a complete object and drops an incomplete one', () => {
    expect(coerceNutrition({ energyKcal: 400, fat: 10, saturates: 2, sugars: 5, salt: 1 })).toEqual({ energyKcal: 400, fat: 10, saturates: 2, sugars: 5, salt: 1 })
    expect(coerceNutrition({ energyKcal: 400, fat: 10, saturates: 2, sugars: 5 })).toBeUndefined()
    expect(coerceNutrition({ energyKcal: 9000, fat: 10, saturates: 2, sugars: 5, salt: 1 })).toBeUndefined()
  })
  it('splits string instructions and sums prep + cook time', () => {
    const r = extractStructuredRecipe(ld({ '@type': 'Recipe', name: 'A', recipeIngredient: ['x'], recipeInstructions: 'One.\nTwo.<br>Three', prepTime: 'PT10M', cookTime: 'PT20M' }))!
    expect(r.steps).toEqual(['One.', 'Two.', 'Three'])
    expect(r.totalTime).toBe(30)
  })
  it('survives broken JSON blocks and returns null without a recipe', () => {
    expect(extractStructuredRecipe('<script type="application/ld+json">{oops</script>')).toBeNull()
    expect(extractStructuredRecipe(ld({ '@type': 'Recipe', name: 'No ingredients' }))).toBeNull()
  })
  it('parses durations', () => {
    expect(parseDurationMinutes('PT45M')).toBe(45)
    expect(parseDurationMinutes('P0DT2H')).toBe(120)
    expect(parseDurationMinutes('soon')).toBeUndefined()
  })
})

describe('microdata extraction', () => {
  const html = `<div itemscope itemtype="https://schema.org/Recipe">
    <h1 itemprop="name">Pancakes</h1><img itemprop="image" src="/p.jpg">
    <meta itemprop="recipeYield" content="6 servings"><time itemprop="totalTime" datetime="PT30M">30 min</time>
    <span itemprop="author" itemscope itemtype="https://schema.org/Person"><span itemprop="name">Ann</span></span>
    <ul><li itemprop="recipeIngredient">200 g flour</li><li itemprop="recipeIngredient">2 eggs</li></ul>
    <div itemprop="recipeInstructions" itemscope itemtype="https://schema.org/HowToStep"><p itemprop="text">Mix.</p></div>
    <p itemprop="recipeInstructions">Fry.</p></div>`
  it('reads props, nested scopes and meta/time/img values', () => {
    const r = extractStructuredRecipe(html)!
    expect(r.title).toBe('Pancakes')
    expect(r.ingredients).toEqual(['200 g flour', '2 eggs'])
    expect(r.steps).toEqual(['Mix.', 'Fry.'])
    expect(r.servings).toBe(6)
    expect(r.totalTime).toBe(30)
    expect(r.image).toBe('/p.jpg')
  })
  it('reads inline markup, unclosed <li>/<p> and skips stray closing tags', () => {
    const r = extractStructuredRecipe(`<div itemscope itemtype="https://schema.org/Recipe"><h1 itemprop="name">Egg <i>fried</i> rice</h1></span>
      <ul><li itemprop="recipeIngredient">2 <b>eggs</b></li><li itemprop="recipeIngredient">rice</ul>
      <p itemprop="recipeInstructions">Fry &amp; serve.</div>`)!
    expect(r.title).toBe('Egg fried rice')
    expect(r.ingredients).toEqual(['2 eggs', 'rice'])
    expect(r.steps).toEqual(['Fry & serve.'])
  })
})

describe('visibleText', () => {
  it('drops scripts, nav and tags', () => {
    const t = visibleText('<nav>Menu</nav><script>x=1</script><h1>Soup</h1><p>1 onion &amp; salt</p>')
    expect(t).toBe('Soup\n1 onion & salt')
  })
})

describe('SSRF host blocking', () => {
  it.each([
    'localhost', 'foo.localhost', '127.0.0.1', '10.0.0.5', '192.168.1.1', '172.16.0.1', '169.254.169.254', '0.0.0.0',
    '2130706433', '0x7f.1', '017700000001', '[::1]', '[::ffff:7f00:1]', '[::ffff:10.0.0.1]', '[fd00::1]', '[fe80::1]', 'intranet', 'printer.local', 'x.internal',
  ])('blocks %s', (h) => expect(isBlockedHost(h)).toBe(true))
  it.each(['example.com', 'www.chefkoch.de', '8.8.8.8', '1.1.1.1'])('allows %s', (h) => expect(isBlockedHost(h)).toBe(false))
  it('checkFetchUrl rejects schemes, credentials, odd ports', () => {
    for (const u of ['ftp://example.com', 'file:///etc/passwd', 'https://u:p@example.com', 'https://example.com:8080', 'http://127.0.0.1/', 'nope'])
      expect(() => checkFetchUrl(u)).toThrow()
    expect(checkFetchUrl('https://example.com/r').hostname).toBe('example.com')
  })
  it('safeFetch rejects a redirect to a private host and enforces the size cap', async () => {
    const redirect = (async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } })) as typeof fetch
    await expect(safeFetch('https://example.com', { maxBytes: 100, timeoutMs: 1000, accept: '*/*', fetchImpl: redirect })).rejects.toMatchObject({ code: 'fetch_failed' })
    const big = (async () => new Response('x'.repeat(500))) as typeof fetch
    await expect(safeFetch('https://example.com', { maxBytes: 100, timeoutMs: 1000, accept: '*/*', fetchImpl: big })).rejects.toMatchObject({ code: 'too_large' })
  })
})

describe('Bring! signing', () => {
  const key = 'test-key'
  const payload = { t: 'Week of 21 December', l: ['2 tomatoes', '1 l milk', 'Käse <b>'], s: 4, g: 'de' as const, i: 1_000_000 }
  it('round-trips the payload', async () => {
    expect(await decodePayload(await encodePayload(payload))).toEqual(payload)
  })
  it('verifies a fresh token', async () => {
    const res = await verifyToken(key, await signToken(key, payload), payload.i + 1000)
    expect(res).toEqual({ ok: true, payload })
  })
  it('rejects expired tokens after 60 minutes', async () => {
    const tok = await signToken(key, payload)
    expect((await verifyToken(key, tok, payload.i + 59 * 60_000)).ok).toBe(true)
    expect(await verifyToken(key, tok, payload.i + 61 * 60_000)).toEqual({ ok: false, reason: 'expired' })
  })
  it('rejects tampered payload, tampered signature and wrong key', async () => {
    const tok = await signToken(key, payload)
    const [p, s] = tok.split('.')
    const forged = await encodePayload({ ...payload, l: ['evil'] })
    expect((await verifyToken(key, `${forged}.${s}`, payload.i)).ok).toBe(false)
    expect((await verifyToken(key, `${p}.${s.slice(0, -1)}${s.endsWith('A') ? 'B' : 'A'}`, payload.i)).ok).toBe(false)
    expect((await verifyToken('other', tok, payload.i)).ok).toBe(false)
    expect((await verifyToken(key, 'garbage', payload.i)).ok).toBe(false)
  })
  it('renders JSON-LD Recipe, escaped, noindex; gone page is 410', async () => {
    const res = renderBringPage(payload, 'https://meal.chaser.page')
    const html = await res.text()
    expect(res.headers.get('x-robots-tag')).toContain('noindex')
    const ldText = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]
    const data = JSON.parse(ldText)
    expect(data['@type']).toBe('Recipe')
    expect(data.recipeIngredient).toEqual(payload.l)
    expect(data.author.name).toBeTruthy()
    expect(data.recipeYield).toBe('4')
    expect(html).not.toContain('<b>')
    expect(renderGone().status).toBe(410)
    expect(await renderGone().text()).toContain('<a href="/">Open Meal Chaser</a>')
  })
  it('builds the deeplink', () => {
    expect(deeplinkFor('https://meal.chaser.page/bring/a.b', 4)).toBe(
      'https://api.getbring.com/rest/bringrecipes/deeplink?url=https%3A%2F%2Fmeal.chaser.page%2Fbring%2Fa.b&source=web&baseQuantity=4&requestedQuantity=4',
    )
  })
})

describe('output coercion', () => {
  it('coerces recipes and drops bad fields', () => {
    const r = coerceRecipe({ title: '  Soup ', servings: '4', totalTimeMinutes: -5, ingredients: ['a', 3, { text: 'b' }, null, ''], steps: 'One\nTwo', tags: { effort: 'EXTREME', cuisine: 'Thai' } })!
    expect(r.title).toBe('Soup')
    expect(r.servings).toBe(4)
    expect(r.totalTime).toBeUndefined()
    expect(r.ingredients).toEqual(['a', '3', 'b'])
    expect(r.steps).toEqual(['One', 'Two'])
    expect(r.tags).toEqual({ cuisine: 'thai' })
    expect(coerceRecipe({ title: 'x', ingredients: [] })).toBeNull()
    expect(coerceRecipe('nope')).toBeNull()
  })
  it('keeps only known low-confidence fields and flags missing ones', () => {
    const r = coerceRecipe({ title: 'x', ingredients: ['a'] })!
    expect(coerceLowConfidence(['title', 'bogus', 'totalTimeMinutes'], r).sort()).toEqual(['servings', 'steps', 'title', 'totalTime'])
  })
  it('restricts links to catalog ids and input ids', () => {
    const cat = new Set(['tomato', 'milk'])
    const out = coerceLinks({ links: [{ id: 'a', itemId: 'tomato', confidence: 95 }, { id: 'b', itemId: 'made_up', confidence: 0.9 }, { id: 'zzz', itemId: 'milk', confidence: 1 }] }, ['a', 'b', 'c'], cat)
    expect(out).toEqual([{ id: 'a', itemId: 'tomato', confidence: 0.95 }, { id: 'b', itemId: null, confidence: 0 }, { id: 'c', itemId: null, confidence: 0 }])
  })
  it('maps scan names to catalog ids, dedupes, drops unknown and low confidence', () => {
    const m = (n: string) => ({ tomato: 'tomato', tomatoes: 'tomato', milk: 'milk' } as Record<string, string>)[n]
    expect(coerceFinds({ items: [{ name: 'tomato', confidence: 0.6 }, { name: 'tomatoes', confidence: 0.9 }, { name: 'ufo', confidence: 1 }, { name: 'milk', confidence: 0.1 }] }, m)).toEqual([{ itemId: 'tomato', confidence: 0.9 }])
  })
  it('tags and confidence helpers', () => {
    expect(coerceTags({ effort: 'quick', dishType: 5 })).toEqual({ effort: 'quick', dishType: '5' })
    expect(coerceTags({ device: 'Air fryer' })).toEqual({ device: 'airFryer' })
    expect(coerceTags({ device: 'slow-cooker' })).toEqual({ device: 'slowCooker' })
    expect(coerceTags({ device: 'microwave' })).toEqual({})
    expect(coerceTags({ dishType: 'Constructor', mainIngredient: '__proto__', cuisine: 'italian' })).toEqual({ cuisine: 'italian' })
    expect(confidence('x')).toBe(0)
    expect(heuristicTags(20)).toEqual({ effort: 'quick' })
    expect(heuristicTags(90)).toEqual({ effort: 'slow' })
    expect(heuristicTags()).toEqual({})
  })
  it('parses model output in several shapes', () => {
    expect(parseModelJson({ choices: [{ message: { content: 'sure: {"a":1} ok' } }] })).toEqual({ a: 1 })
    expect(parseModelJson({ response: { a: 2 } })).toEqual({ a: 2 })
    expect(parseModelJson({ choices: [{ message: { content: 'no json' } }] })).toBeUndefined()
  })
})

describe('security hardening', () => {
  it.each(['[::7f00:1]', '[::127.0.0.1]', '[2002:7f00:1::]', '[64:ff9b::7f00:1]', '[2606:4700::1111]', '127.1', '0177.0.0.1', '0x7f000001', '100.64.0.1', '[::ffff:a9fe:a9fe]'])(
    'blocks %s', (h) => expect(isBlockedHost(h)).toBe(true))
  it('rejects IPv6 literal URLs', () => {
    expect(() => checkFetchUrl('http://[::ffff:127.0.0.1]/')).toThrow()
    expect(() => checkFetchUrl('http://[::1]:80/')).toThrow()
  })
  it('escapes </script> and HTML from item names in the Bring! page', async () => {
    const evil = '</script><script>alert(1)</script><img src=x onerror=alert(1)>'
    const res = renderBringPage({ t: evil, l: [evil, '"quoted" & more'], s: 2, g: 'en', i: 1 }, 'https://meal.chaser.page')
    const html = await res.text()
    expect(html.match(/<script/g)).toHaveLength(1)
    expect(html.match(/<\/script>/g)).toHaveLength(1)
    expect(html).not.toContain('<img')
    const ldText = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]
    expect(JSON.parse(ldText).recipeIngredient[0]).toBe(evil)
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(renderGone().headers.get('content-security-policy')).toContain("default-src 'none'")
  })
  it('caps a body without content-length (chunked)', async () => {
    const chunk = new Uint8Array(1000)
    const stream = new ReadableStream({ start(c) { for (let i = 0; i < 10; i++) c.enqueue(chunk); c.close() } })
    const req = new Request('https://x.test/', { method: 'POST', body: stream, duplex: 'half' } as RequestInit)
    await expect(readBodyCapped(req, 5000)).rejects.toMatchObject({ code: 'too_large' })
    const ok = new Request('https://x.test/', { method: 'POST', body: 'hello' })
    expect((await readBodyCapped(ok, 5000)).length).toBe(5)
  })
  it('sniffs image types from bytes, not from the declared type', () => {
    const pad = new Uint8Array(20)
    expect(sniffImage(Uint8Array.from([0xff, 0xd8, 0xff, ...pad]))).toBe('image/jpeg')
    expect(sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...pad]))).toBe('image/png')
    expect(sniffImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull()
    expect(sniffImage(new TextEncoder().encode('GIF89a.........................'))).toBeNull()
  })
  it('maps AI errors: quota stays quota, capacity is busy, everything else is ai_failed and never leaks the message', () => {
    expect(() => mapAiError(new Error('4006: daily free allocation exceeded'))).toThrowError(expect.objectContaining({ code: 'ai_quota_exhausted' }))
    expect(() => mapAiError(new Error('3040: Capacity temporarily exceeded'))).toThrowError(expect.objectContaining({ code: 'ai_busy', status: 503 }))
    expect(() => mapAiError(new Error('429 Too Many Requests'))).toThrowError(expect.objectContaining({ code: 'ai_busy' }))
    try { mapAiError(new Error('secret upstream body')) } catch (e) {
      expect(e).toMatchObject({ code: 'ai_failed', status: 502 })
      expect(JSON.stringify(e)).not.toContain('secret')
    }
  })
  const env = (overrides = {}) => ({
    AI_LIMITER: { limit: async () => ({ success: true }) }, BRING_LIMITER: { limit: async () => ({ success: true }) },
    TURNSTILE_SECRET: 's', BRING_SIGNING_KEY: 'k', AI: {}, ...overrides,
  }) as never
  const ctx = { waitUntil() {} } as never
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    new Request(`https://meal.chaser.page${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-turnstile-response': 't', 'cf-connecting-ip': '1.2.3.4', ...headers }, body: JSON.stringify(body) })
  const withSiteverify = (result: object) => vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(result)))
  it('rejects Turnstile tokens with the wrong hostname or action, and sends remoteip', async () => {
    for (const result of [{ success: true, hostname: 'evil.test', action: 'ai' }, { success: true, hostname: 'meal.chaser.page', action: 'other' }, { success: true, hostname: 'meal.chaser.page' }, { success: false }]) {
      const spy = withSiteverify(result)
      const res = await worker.fetch(post('/api/tags', { title: 'a', ingredients: ['b'] }), env(), ctx)
      expect(res.status).toBe(403)
      expect(((spy.mock.calls[0][1] as RequestInit).body as FormData).get('remoteip')).toBe('1.2.3.4')
      spy.mockRestore()
    }
  })
  it('accepts a Turnstile test-key result (no action) on localhost only', async () => {
    const testKey = { success: true, hostname: 'example.com', metadata: { result_with_testing_key: true } }
    let spy = withSiteverify(testKey)
    const prod = await worker.fetch(post('/api/tags', { title: 'a', ingredients: ['b'] }), env(), ctx)
    expect(prod.status).toBe(403)
    spy.mockRestore()
    spy = withSiteverify(testKey)
    const local = new Request('http://localhost:5173/api/tags', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-turnstile-response': 't' }, body: JSON.stringify({ title: 'a', ingredients: ['b'] }) })
    const res = await worker.fetch(local, env(), ctx)
    expect(await res.json()).not.toEqual({ error: 'turnstile_failed' }) // passes Turnstile; the stub AI then fails
    spy.mockRestore()
  })
  it('rejects oversized JSON, wrong content type, and sets security headers on errors', async () => {
    const spy = withSiteverify({ success: true, hostname: 'meal.chaser.page', action: 'ai' })
    const big = await worker.fetch(post('/api/tags', { title: 'a', ingredients: ['x'.repeat(300_000)] }), env(), ctx)
    expect(big.status).toBe(413)
    const wrongType = await worker.fetch(post('/api/tags', { title: 'a' }, { 'content-type': 'text/plain' }), env(), ctx)
    expect(wrongType.status).toBe(400)
    expect(big.headers.get('x-content-type-options')).toBe('nosniff')
    expect(big.headers.get('permissions-policy')).toContain('camera=(self)')
    spy.mockRestore()
  })
  it('requires Turnstile on /api/bring', async () => {
    const body = { title: 't', lines: ['a'], servings: 2 }
    const spy = withSiteverify({ success: true, hostname: 'meal.chaser.page', action: 'ai' })
    const none = await worker.fetch(post('/api/bring', body, { 'cf-turnstile-response': '' }), env(), ctx)
    expect(none.status).toBe(403)
    expect(await none.json()).toEqual({ error: 'turnstile_failed' })
    expect((await worker.fetch(post('/api/bring', body), env(), ctx)).status).toBe(200)
    spy.mockRestore()
    const bad = withSiteverify({ success: false })
    expect((await worker.fetch(post('/api/bring', body), env(), ctx)).status).toBe(403)
    bad.mockRestore()
  })
  it('returns a generic body for unexpected errors', async () => {
    const spy = withSiteverify({ success: true, hostname: 'meal.chaser.page', action: 'ai' })
    const res = await worker.fetch(post('/api/bring', { title: 't', lines: ['a'], servings: 2 }), env({ BRING_SIGNING_KEY: undefined }), ctx)
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'server_error' })
    spy.mockRestore()
  })
})

describe('imageSize', () => {
  it('reads baseline and progressive JPEG', () => {
    expect(imageSize(jpegHeader(1600, 900), 'image/jpeg')).toEqual({ w: 1600, h: 900 })
    expect(imageSize(jpegHeader(1201, 1600, 0xc2), 'image/jpeg')).toEqual({ w: 1201, h: 1600 })
  })
  it('reads PNG', () => {
    expect(imageSize(pngHeader(1600, 1200), 'image/png')).toEqual({ w: 1600, h: 1200 })
    expect(imageSize(pngHeader(70000, 3), 'image/png')).toEqual({ w: 70000, h: 3 })
  })
  it('reads WEBP VP8, VP8L and VP8X', () => {
    expect(imageSize(webpHeader('VP8 ', 1600, 1000), 'image/webp')).toEqual({ w: 1600, h: 1000 })
    expect(imageSize(webpHeader('VP8L', 1600, 1000), 'image/webp')).toEqual({ w: 1600, h: 1000 })
    expect(imageSize(webpHeader('VP8X', 1601, 2000), 'image/webp')).toEqual({ w: 1601, h: 2000 })
  })
  it('returns null for truncated and garbage headers', () => {
    expect(imageSize(jpegHeader(10, 10).subarray(0, 24), 'image/jpeg')).toBeNull()
    expect(imageSize(Uint8Array.from([0xff, 0xd8, 0xff, ...new Uint8Array(20)]), 'image/jpeg')).toBeNull()
    expect(imageSize(pngHeader(10, 10).subarray(0, 20), 'image/png')).toBeNull()
    expect(imageSize(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Uint8Array(20)]), 'image/png')).toBeNull()
    expect(imageSize(webpHeader('VP8L', 10, 10).subarray(0, 22), 'image/webp')).toBeNull()
    expect(imageSize(riff([...ascii('JUNK'), ...new Uint8Array(20)]), 'image/webp')).toBeNull()
  })
})
