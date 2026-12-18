// Daily check of the Bring! recipe-import link (spec §12). Plain Node, no deps.
// Usage: node scripts/check-bring.mjs [baseUrl]
const base = (process.argv[2] || process.env.BASE_URL || 'https://meal.chaser.page').replace(/\/$/, '')
const lines = ['500 g Spaghetti', '2 Zwiebeln', '1 Dose Tomaten', '200 g Hackfleisch', '1 Bund Basilikum']

const fail = (msg) => {
  console.error(`FAIL: ${msg}`)
  process.exit(1)
}
const t = () => ({ signal: AbortSignal.timeout(20000) })

try {
  const r = await fetch(`${base}/api/bring`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Link check', lines, servings: 2, lang: 'de' }),
    ...t(),
  })
  if (!r.ok) fail(`POST /api/bring -> ${r.status} ${(await r.text()).slice(0, 200)}`)
  const { pageUrl, deeplink } = await r.json()
  if (!pageUrl || !deeplink) fail('response lacks pageUrl or deeplink')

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
  console.log(`OK: page JSON-LD valid (${recipe.recipeIngredient.length} ingredients); Bring! answered ${d.status}${loc ? ` -> ${loc.slice(0, 60)}` : ''}`)
} catch (e) {
  fail(e?.message || String(e))
}
