// Regression: extraction must stay linear on hostile ~2 MB pages (CWE-1333, ReDoS).
import { describe, expect, it } from 'vitest'
import { decodeHtml, extractStructuredRecipe, ogImages, pageTitle, parseMicrodata, visibleText } from './extract'

const SIZE = 2 * 1024 * 1024
const BUDGET_MS = 1000
const rep = (s: string) => s.repeat(Math.ceil(SIZE / s.length))
const LD_OPEN = '<script type="application/ld+json">'
const MICRO = '<div itemscope itemtype="https://schema.org/Recipe">'

/** CPU milliseconds, not elapsed time: on a busy machine elapsed time also counts the wait for a core. */
function timed(fn: () => unknown): number {
  const start = process.cpuUsage()
  fn()
  const { user, system } = process.cpuUsage(start)
  return (user + system) / 1000
}

const cases: Record<string, string> = {
  'script starts, no ">"': rep('<script '),
  'ld+json openings, no closing tag': rep(LD_OPEN),
  'JSON-LD name of "<" characters': `${LD_OPEN}${JSON.stringify({ '@type': 'Recipe', name: '<'.repeat(1.9 * 1024 * 1024), recipeIngredient: ['x'] })}</script>`,
  'JSON-LD instructions of "<" characters': `${LD_OPEN}${JSON.stringify({ '@type': 'Recipe', name: 'A', recipeIngredient: ['x'], recipeInstructions: '<'.repeat(1.9 * 1024 * 1024) })}</script>`,
  'comment starts, never closed': MICRO + rep('<!--'),
  'tag starts "<a", no ">"': MICRO + rep('<a'),
  'tag starts with open quote': MICRO + rep('<a "'),
  'unclosed script/nav/title tags': MICRO + rep('<script> <nav> <title> '),
  'meta starts, no ">"': rep('<meta '),
  '30k distinct og:image tags': Array.from({ length: 30000 }, (_, i) => `<meta property="og:image" content="https://x.test/${i}.jpg">`).join(''),
  'no-recipe page of "<" characters': rep('<'),
  'no-recipe page of unclosed blocks': rep('<header><form><svg>'),
  '"<title" starts, no ">"': rep('<title'),
  'JSON-LD nutrition values of digits and separators': `${LD_OPEN}${JSON.stringify({ '@type': 'Recipe', name: 'A', recipeIngredient: ['x'], nutrition: { calories: '1,'.repeat(1_000_000), fatContent: '1 '.repeat(900_000) + 'g', sodiumContent: '0.'.repeat(900_000) } })}</script>`,
  // parseMicrodata's per-token work must not grow with the depth of unclosed elements.
  'unclosed "<b>" with text': MICRO + rep('<b>x'),
  'deep stack, then void tags': MICRO + '<a>'.repeat(200_000) + '<br>'.repeat(199_000),
  'deep stack, then unmatched closing tags': MICRO + '<a>'.repeat(200_000) + '</b>'.repeat(199_000),
  'nested itemprops around 1 MB of text': MICRO + '<b itemprop="x">'.repeat(50_000) + 'y'.repeat(1_000_000) + '</b>'.repeat(50_000),
}

describe('extraction is linear on hostile input', () => {
  for (const [name, html] of Object.entries(cases)) {
    it(`${name} (${(html.length / 1024 / 1024).toFixed(1)} MB) finishes within ${BUDGET_MS} ms`, () => {
      const ms = timed(() => {
        extractStructuredRecipe(html)
        parseMicrodata(html)
        visibleText(html)
        ogImages(html)
        pageTitle(html)
      })
      expect(ms).toBeLessThan(BUDGET_MS)
    })
  }
})

it('a meta charset followed by 64 KB of spaces is linear too', () => {
  const bytes = new TextEncoder().encode(`<meta charset=${' '.repeat(65_000)}<`)
  expect(timed(() => decodeHtml(bytes))).toBeLessThan(BUDGET_MS)
})
