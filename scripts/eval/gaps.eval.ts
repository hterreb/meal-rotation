// Catalog gaps (nutrition 4.6): the ingredient lines the device cannot link, over many recipe pages, sorted by weight.
// Runs the app's path (page -> extractStructuredRecipe -> draft lines -> local link), as nutrition.eval.ts does.
// Data: private folder (EVAL_DIR, default ~/meal-chaser-eval), SET=<set file in the folder> (default nutrition/corpus/set.json).
// Prints the unlinked item texts with the number of recipes and the summed share of their recipe's weighed grams.
// "none": no catalog phrase in the text (a gap the AI cannot fill from its candidates either); "part": a catalog phrase inside, the AI decides at save.
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { it } from 'vitest'
import { extractStructuredRecipe } from '../../worker/extract'
import { draftFromImported, toLines } from '../../src/features/recipes/draft'
import { linkLine } from '../../src/db/links'
import { lineGrams, type ItemNutritionInfo } from '../../src/domain/nutrition'
import items from '../../src/domain/nutrition-data/items.json'

const DIR = process.env.EVAL_DIR ?? join(homedir(), 'meal-chaser-eval')
const TOP = Number(process.env.TOP ?? 120)
type Entry = { url: string; lang: 'en' | 'de'; site: string; file: string }

it('catalog gaps', () => {
  const set: Entry[] = JSON.parse(readFileSync(join(DIR, process.env.SET ?? 'nutrition/corpus/set.json'), 'utf8'))
  const gaps = new Map<string, { recipes: number; share: number; none: boolean; example: string }>()
  let recipes = 0
  let weighed = 0
  let unlinkedWeight = 0
  for (const e of set) {
    const raw = extractStructuredRecipe(readFileSync(join(DIR, e.file), 'utf8'))
    if (!raw) continue
    const draft = draftFromImported({ title: raw.title, ingredients: raw.ingredients, servings: raw.servings, steps: [], tags: {} }, { sourceType: 'url' }, e.lang)
    let n = 0
    const lines = toLines(draft, 'r', () => `l${n++}`).map((l) => {
      const m = linkLine(l.itemText ?? '', { unit: l.unit, note: l.note }, new Map())
      const info = m.itemId ? (items as Record<string, ItemNutritionInfo>)[m.itemId] : undefined
      return { l, linked: !!m.itemId, none: m.confidence === 0, grams: lineGrams(l, info).grams ?? 0 }
    })
    const total = lines.reduce((s, x) => s + x.grams, 0)
    if (total <= 0) continue
    recipes++
    weighed += total
    for (const x of lines) {
      if (x.linked) continue
      unlinkedWeight += x.grams
      const key = `${e.lang}|${(x.l.itemText ?? '').toLowerCase().trim()}`
      const g = gaps.get(key) ?? { recipes: 0, share: 0, none: x.none, example: x.l.rawText }
      g.recipes++
      g.share += x.grams / total
      gaps.set(key, g)
    }
  }
  console.log(`${recipes} recipes, unlinked share of weighed grams: ${((100 * unlinkedWeight) / weighed).toFixed(1)}%`)
  for (const [k, g] of [...gaps].sort((a, b) => b[1].share - a[1].share).slice(0, TOP)) {
    console.log(`${g.share.toFixed(2).padStart(6)} ${String(g.recipes).padStart(3)} ${g.none ? 'none' : 'part'}  ${k.padEnd(48).slice(0, 48)} | ${g.example.slice(0, 64)}`)
  }
}, 300_000)
