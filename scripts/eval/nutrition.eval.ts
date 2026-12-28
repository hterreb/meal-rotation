// Nutrition accuracy test (nutrition spec §4 acceptance): energy per serving calculated from the ingredients,
// against the energy the recipe page states. Runs the app's own path: page -> extractStructuredRecipe -> draft lines ->
// local link (and the AI links cached by link_nutrition.py) -> calculateNutrition. The page's stated values are left out.
// Data: private folder (EVAL_DIR, default ~/meal-chaser-eval), file nutrition/set.json (SET=<path in the folder> for another set). See README.md.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { it } from 'vitest'
import { extractStructuredRecipe, parseJsonLdBlocks } from '../../worker/extract'
import { draftFromImported, toLines } from '../../src/features/recipes/draft'
import { linkLine } from '../../src/db/links'
import { MATCH_THRESHOLD } from '../../src/domain/match'
import { CATALOG } from '../../src/domain/catalog'
import { lineGrams, nutritionFacts, rateRecipe, tableFor, type NutritionData } from '../../src/domain/nutrition'
import type { IngredientLine } from '../../src/db/types'
import items from '../../src/domain/nutrition-data/items.json'
import cofid from '../../src/domain/nutrition-data/cofid.json'
import bls from '../../src/domain/nutrition-data/bls.json'
import usda from '../../src/domain/nutrition-data/usda.json'

const DIR = process.env.EVAL_DIR ?? join(homedir(), 'meal-chaser-eval')
const TAG = process.env.TAG ?? ''
const TABLES = { cofid, bls, usda } as const
const CATALOG_IDS = new Set(CATALOG.map((c) => c.id))

type Entry = { url: string; lang: 'en' | 'de'; site: string; file: string; doubtful?: string }
type Link = { itemId: string | null; confidence: number }

/** schema.org calories of one serving: "452 calories", "980 kcal", "405". */
function statedKcal(html: string): number | undefined {
  const nodes: unknown[] = []
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      const t = o['@type']
      if (t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'))) nodes.push(o)
      if (o['@graph']) walk(o['@graph'])
    }
  }
  walk(parseJsonLdBlocks(html))
  for (const n of nodes) {
    const cal = ((n as Record<string, unknown>).nutrition as Record<string, unknown> | undefined)?.calories
    const m = String(cal ?? '').replace(',', '.').match(/\d+(\.\d+)?/)
    if (m) return Number(m[0])
  }
  return undefined
}

it('nutrition accuracy', () => {
  const all: Entry[] = JSON.parse(readFileSync(join(DIR, process.env.SET ?? 'nutrition/set.json'), 'utf8'))
  // A page value marked doubtful when the set was collected never counts (spec §4).
  const set = all.filter((e) => !e.doubtful)
  const linksFile = join(DIR, 'nutrition/links.json')
  const links: Record<string, Link> = existsSync(linksFile) ? JSON.parse(readFileSync(linksFile, 'utf8')) : {}
  const unmatched = new Map<string, { recipe: string; lang: string; text: string }>()
  const rows = []

  for (const e of set) {
    const html = readFileSync(join(DIR, e.file), 'utf8')
    const raw = extractStructuredRecipe(html)
    const kcal = statedKcal(html)
    if (!raw || !kcal || !raw.servings) { rows.push({ ...e, skipped: !raw ? 'no recipe' : !kcal ? 'no calories' : 'no servings' }); continue }
    const draft = draftFromImported({ title: raw.title, ingredients: raw.ingredients, servings: raw.servings, steps: [], tags: {} }, { sourceType: 'url' }, e.lang)
    let n = 0
    const base = toLines(draft, 'r', () => `l${n++}`)
    const data: NutritionData = { items: items as never, table: TABLES[tableFor({}, e.lang)] as never, fallback: usda as never }

    const run = (withAi: boolean) => {
      const lines: IngredientLine[] = base.map((l) => {
        const m = linkLine(l.itemText ?? '', { unit: l.unit, note: l.note }, new Map())
        if (m.itemId) return { ...l, itemId: m.itemId }
        const text = (l.itemText ?? '').trim()
        if (text) unmatched.set(`${e.file}|${text}`, { recipe: e.file, lang: e.lang, text })
        const ai = withAi ? links[`${e.lang}|${text}`] : undefined
        return ai?.itemId && ai.confidence >= MATCH_THRESHOLD && CATALOG_IDS.has(ai.itemId) ? { ...l, itemId: ai.itemId } : { ...l }
      })
      if (withAi && process.env.SHOW && (process.env.SHOW === '*' || raw.title.toLowerCase().includes(process.env.SHOW.toLowerCase()))) {
        console.log(`--- ${raw.title} (${raw.servings} servings, stated ${kcal} kcal)`)
        for (const l of lines) {
          const info = l.itemId ? data.items[l.itemId] : undefined
          const g = lineGrams(l, info)
          const v = l.itemId ? (data.table.items[l.itemId]?.v[0] ?? data.fallback?.items[l.itemId]?.v[0]) : undefined
          const k = g.grams !== undefined && v != null ? Math.round((g.grams * v) / 100 / raw.servings) : '-'
          console.log(`  ${l.rawText.slice(0, 60).padEnd(60)} | q ${l.quantity ?? '-'} ${l.unit ?? ''} | ${l.itemId ?? '(none)'} | ${g.grams ?? '-'} g ${g.note ?? ''} | ${k} kcal/serving`)
        }
      }
      const res = nutritionFacts({ id: 'r', servings: raw.servings }, lines, data)
      if (res.status !== 'ok') return { status: res.status, notes: res.status === 'notEnoughData' ? res.notes.length : 0 }
      const f = res.facts
      const rating = rateRecipe(f, f.vegetableGrams)
      return {
        status: rating ? 'ok' : 'notEnoughData',
        kcal: Math.round(f.energyKcal),
        err: Math.round(((f.energyKcal - kcal) / kcal) * 1000) / 10,
        coverage: Math.round(f.coverage * 100) / 100,
        label: rating?.label,
        // The label from the page's own fat, saturates, sugars and salt, with our serving weight and vegetables: information only, the targets are on energy.
        pageLabel: raw.nutrition ? rateRecipe({ ...raw.nutrition, servingWeight: f.servingWeight }, f.vegetableGrams)?.label : undefined,
        levels: rating?.levels,
        pageLevels: raw.nutrition ? rateRecipe({ ...raw.nutrition, servingWeight: f.servingWeight }, f.vegetableGrams)?.levels : undefined,
        notCounted: f.assumptions.filter((x) => x.kind === 'unmatched' || x.kind === 'noWeight')
          .map((x) => `${x.kind === 'noWeight' ? 'no weight' : 'unmatched'}: ${lines.find((l) => l.id === x.lineId)?.rawText}`),
        unlinked: lines.filter((l) => !l.itemId).length,
      }
    }
    rows.push({ ...e, title: raw.title, servings: raw.servings, stated: kcal, pageValues: !!raw.nutrition, lines: base.length, local: run(false), ai: run(true) })
  }

  writeFileSync(join(DIR, 'nutrition/unmatched.json'), JSON.stringify([...unmatched.values()], null, 1))
  writeFileSync(join(DIR, `nutrition/results${TAG}.json`), JSON.stringify(rows, null, 1))

  const tested = rows.filter((r) => !('skipped' in r)) as Extract<(typeof rows)[number], { local: unknown }>[]
  const summary = (k: 'local' | 'ai') => {
    const ok = tested.filter((r) => r[k].status === 'ok')
    const errs = ok.map((r) => (r[k] as { err: number }).err).sort((a, b) => a - b)
    const within = (p: number) => errs.filter((x) => Math.abs(x) <= p).length
    const pct = (n: number) => Math.round((100 * n) / tested.length)
    const med = (a: number[]) => (a.length ? a[Math.floor(a.length / 2)] : NaN)
    const medAbs = med(errs.map(Math.abs).sort((a, b) => a - b))
    // Target (nutrition spec §4, decided 27 December 2026): median |error| at most 15% and 80% within ±25%; a recipe without a label is a miss.
    const pass = medAbs <= 15 && pct(within(25)) >= 80
    return `${k.padEnd(5)} labelled ${ok.length}/${tested.length} (${pct(ok.length)}%, target 85%)` +
      ` | median |error| ${medAbs}% (target ≤ 15%) | within ±25%: ${within(25)}/${tested.length} (${pct(within(25))}%, target 80%)` +
      ` | within ±15%: ${pct(within(15))}% | median error ${med(errs)}% | ${pass ? 'PASS' : 'FAIL'}`
  }
  for (const r of rows) {
    if ('skipped' in r) { console.log(`SKIP ${r.lang} ${r.site} ${r.file}: ${r.skipped}`); continue }
    const a = r.ai as Record<string, unknown>
    console.log(`${r.lang} ${r.site.padEnd(20).slice(0, 20)} ${String(r.title).padEnd(42).slice(0, 42)} stated ${String(r.stated).padStart(4)}` +
      ` calc ${String(a.kcal ?? '-').padStart(4)} err ${String(a.err ?? '-').padStart(6)}% cov ${a.coverage ?? '-'} ${a.status}` +
      `${(a.notCounted as string[] | undefined)?.length ? ` | ${(a.notCounted as string[]).join('; ')}` : ''}`)
  }
  console.log(`\n${tested.length} recipes tested, ${rows.length - tested.length} skipped, ${all.length - set.length} dropped as doubtful`)
  console.log(summary('local'))
  console.log(summary('ai'))
  const full = tested.filter((r) => r.pageValues)
  const same = full.filter((r) => (r.ai as { label?: string; pageLabel?: string }).label !== undefined && (r.ai as { label?: string }).label === (r.ai as { pageLabel?: string }).pageLabel)
  console.log(`ai    same label as the page's own values: ${same.length}/${full.length} (${full.length ? Math.round((100 * same.length) / full.length) : '-'}%; ${full.length} pages state fat, saturates, sugars and salt; information only)`)
}, 120_000)
