// Daily check of the Bring! recipe-import link (spec §12). Plain Node, no deps.
// Usage: BRING_SIGNING_KEY=... node scripts/check-bring.mjs [baseUrl]
// POST /api/bring needs Turnstile, which CI cannot pass. The script signs the page token itself with BRING_SIGNING_KEY.
import { signBringToken } from './bring-sign.mjs'
const base = (process.argv[2] || process.env.BASE_URL || 'https://meal.chaser.page').replace(/\/$/, '')
const lines = ['500 g Spaghetti', '2 Zwiebeln', '1 Dose Tomaten', '200 g Hackfleisch', '1 Bund Basilikum']

const fail = (msg) => {
  console.error(`FAIL: ${msg}`)
  process.exit(1)
}
const key = process.env.BRING_SIGNING_KEY
if (!key) fail('BRING_SIGNING_KEY is not set (the check signs its own page address; POST /api/bring needs Turnstile)')
const t = () => ({ signal: AbortSignal.timeout(20000) })

// Realistic long week: 40 merged German lines, incl. "Item (1 Dose + 400 g)" style from toBringLines.
const longLines = [
  ...['Zwiebeln', 'Knoblauch', 'Karotten', 'Paprika', 'Zucchini', 'Gurke', 'Tomaten', 'Kartoffeln', 'Lauch', 'Spinat'].map((n, i) => `${i + 2} ${n}`),
  ...['Spaghetti', 'Reis', 'Mehl', 'Zucker', 'Haferflocken', 'Linsen', 'Couscous', 'Penne'].map((n, i) => `${(i + 1) * 100} g ${n}`),
  ...['Tomaten, gehackt', 'Kokosmilch', 'Kichererbsen', 'Mais', 'Kidneybohnen', 'Tomatenmark'].map((n, i) => `${n} (${i + 1} Dose + ${(i + 1) * 100} g)`),
  ...['Milch', 'Sahne', 'Joghurt', 'Butter', 'Eier', 'Parmesan', 'Feta'].map((n, i) => `${i + 1} ${n}`),
  ...['Hackfleisch', 'Haehnchenbrust', 'Lachs'].map((n, i) => `${(i + 2) * 150} g ${n}`),
  ...['Basilikum', 'Petersilie', 'Koriander', 'Zitrone', 'Olivenoel', 'Sojasauce'].map((n, i) => `${i + 1} ${n}`),
]
if (longLines.length !== 40) throw new Error(`long week has ${longLines.length} lines, want 40`)

// Same address and deeplink the Worker builds in /api/bring.
const signed = (input) => {
  const pageUrl = `${base}/bring/${signBringToken(key, input)}`
  const deeplink = `https://api.getbring.com/rest/bringrecipes/deeplink?url=${encodeURIComponent(pageUrl)}&source=web&baseQuantity=${input.servings}&requestedQuantity=${input.servings}`
  return { pageUrl, deeplink }
}

async function longWeek() {
  const { pageUrl } = signed({ title: 'Long week check', lines: longLines, servings: 4, lang: 'de' })
  const pr = await fetch(`https://api.getbring.com/rest/bringrecipes/parser?url=${encodeURIComponent(pageUrl)}`, t())
  if (!pr.ok) fail(`long week: Bring! parser -> ${pr.status} ${(await pr.text()).slice(0, 200)}`)
  const data = await pr.json()
  const items = (data.items || data.ingredients || data.recipe?.items || []).map((i) => (typeof i === 'string' ? i : i.itemId || i.name || i.displayName || ''))
  if (items.length !== 40) fail(`long week: Bring! parsed ${items.length} items, want 40 (keys: ${Object.keys(data).join(',')})`)
  const bad = items.filter((n) => !n.trim() || /<|&[a-z]+;|undefined|null/i.test(n))
  if (bad.length) fail(`long week: unclean item names: ${bad.slice(0, 5).join(' | ')}`)
  console.log(`OK: long week, Bring! parser returned ${items.length} clean items (e.g. ${items.slice(0, 3).join(' | ')})`)
}

try {
  const { pageUrl, deeplink } = signed({ title: 'Link check', lines, servings: 2, lang: 'de' })

  const p = await fetch(pageUrl, t())
  if (!p.ok) fail(`GET pageUrl -> ${p.status}`)
  const html = await p.text()
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
  let recipe
  for (const b of blocks) {
    try {
      const j = JSON.parse(b[1])
      const found = [].concat(j, j['@graph'] || []).find((x) => x && [].concat(x['@type']).includes('Recipe'))
      if (found) { recipe = found; break }
    } catch {}
  }
  if (!recipe) fail('no Recipe JSON-LD on page')
  for (const k of ['name', 'author', 'recipeIngredient']) {
    const v = recipe[k]
    if (!v || (Array.isArray(v) && !v.length)) fail(`JSON-LD missing ${k}`)
  }
  if (recipe.recipeIngredient.length !== lines.length) fail(`expected ${lines.length} ingredients, got ${recipe.recipeIngredient.length}`)

  const d = await fetch(deeplink, { redirect: 'manual', ...t() })
  const loc = d.headers.get('location') || ''
  // A redirect into an app scheme (non-http) means Bring!'s server accepted the link.
  const ok = (d.status >= 200 && d.status < 400) || d.type === 'opaqueredirect'
  if (!ok) fail(`Bring! deeplink -> ${d.status}`)
  await longWeek()
  console.log(`OK: page JSON-LD valid (${recipe.recipeIngredient.length} ingredients); Bring! answered ${d.status}${loc ? ` -> ${loc.slice(0, 60)}` : ''}`)
} catch (e) {
  fail(e?.message || String(e))
}
