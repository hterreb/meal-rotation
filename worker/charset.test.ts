// Page text: named entities and the page's charset (audit N21).
import { describe, expect, it } from 'vitest'
import { decodeEntities, decodeHtml } from './extract'
import { safeFetch } from './http'

/** Latin-1 bytes of a string (all code points below 256). */
const latin1 = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))

describe('decodeEntities', () => {
  it('decodes the Latin-1 names, case-sensitive, plus fractions and punctuation', () => {
    expect(decodeEntities('K&auml;sesp&auml;tzle &Ouml;l &szlig; cr&egrave;me br&ucirc;l&eacute;e')).toBe('Käsespätzle Öl ß crème brûlée')
    expect(decodeEntities('&frac12; TL, &frac34; l, &frac13; EL, 2&times;180&deg;, &sup2;')).toBe('½ TL, ¾ l, ⅓ EL, 2×180°, ²')
    expect(decodeEntities('&bdquo;Oma&ldquo; &rsquo; &ndash; &hellip; K&shy;uchen')).toBe('„Oma“ ’ - ... Kuchen')
  })
  it('leaves unknown names and object keys alone', () => {
    expect(decodeEntities('&nope; &constructor; &AMP;')).toBe('&nope; &constructor; &')
  })
})

describe('decodeHtml', () => {
  const body = 'Möhre'
  it('uses the header charset first, then the meta tag, then UTF-8', () => {
    expect(decodeHtml(latin1(body), 'ISO-8859-1')).toBe(body)
    expect(decodeHtml(latin1(`<meta charset="iso-8859-1">${body}`))).toContain(body)
    expect(decodeHtml(latin1(`<meta http-equiv="Content-Type" content="text/html; charset=windows-1252">${body}`))).toContain(body)
    expect(decodeHtml(new TextEncoder().encode(body))).toBe(body)
    expect(decodeHtml(new TextEncoder().encode(`<meta charset="utf-16">${body}`))).toContain(body)
    expect(decodeHtml(new TextEncoder().encode(`<meta charset="iso-8859-1">${body}`), 'utf-8')).toContain(body)
  })
  it('falls back to UTF-8 for an unknown label', () => {
    expect(decodeHtml(new TextEncoder().encode(body), 'x-nonsense')).toBe(body)
    expect(decodeHtml(new TextEncoder().encode(`<meta charset=bogus>${body}`))).toContain(body)
  })
  it('stays fast on a page full of broken meta tags', () => {
    // The input is made before the clock starts: that takes longer than the decoding.
    const pages = [latin1('<meta charset='.repeat(150_000)), latin1('<meta '.repeat(300_000))]
    const text = '&a'.repeat(1_000_000)
    const t = performance.now()
    pages.forEach((p) => decodeHtml(p))
    decodeEntities(text)
    expect(performance.now() - t).toBeLessThan(1000)
  })
})

describe('safeFetch', () => {
  it('returns the charset of the Content-Type header', async () => {
    const fetchImpl = (async () => new Response('x', { headers: { 'content-type': 'text/html; Charset="ISO-8859-1"' } })) as typeof fetch
    const r = await safeFetch('https://example.com/', { maxBytes: 10, timeoutMs: 1000, accept: 'text/html', fetchImpl })
    expect([r.contentType, r.charset]).toEqual(['text/html', 'ISO-8859-1'])
  })
})
