// Save flow for the review screen: local matching, AI linking and tags only when online, then one transaction.
import { fetchTags, linkIngredients } from '../../api/client'
import { db } from '../../db/db'
import { saveRecipe } from '../../db/recipes'
import type { Language } from '../../i18n/core'
import { CATALOG } from '../../domain/catalog'
import { linkLine, loadOverrides } from '../../db/links'
import { MATCH_THRESHOLD } from '../../domain/match'
import { weekStartFor } from '../../domain/rotation'
import { bestDayForRecipe, type Suggestion } from '../../domain/suggest'
import type { RecipeTags, WeekPlan } from '../../db/types'
import { effortFromTime, toLines, toRecipe, type RecipeDraft } from './draft'

const CATALOG_IDS = new Set(CATALOG.map((c) => c.id))
const PERISHABLE = new Set(CATALOG.filter((c) => c.perishable).map((c) => c.id))

/** AI help is optional at save time: stop waiting after a few seconds. */
const AI_WAIT_MS = 8000
const withTimeout = <T,>(p: Promise<T>): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), AI_WAIT_MS))])

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false

export async function saveDraft(draft: RecipeDraft, lang: Language): Promise<string> {
  const id = draft.id ?? crypto.randomUUID()
  const recipe = toRecipe(draft, id)
  const lines = toLines(draft, id)
  const byId = new Map(draft.lines.map((l) => [l.id ?? '', l]))

  // 1. Local match for every line whose item text is new or still unmatched.
  const overrides = await loadOverrides()
  const unmatched: { id: string; text: string }[] = []
  for (const line of lines) {
    const prev = byId.get(line.id)
    const text = line.itemText ?? ''
    const m = linkLine(text, { unit: line.unit, note: line.note }, overrides)
    if (!m.overridden && prev?.matchedText === text && prev.itemId) continue // unchanged and already linked
    delete line.itemId
    delete line.matchConfidence
    if (m.overridden) {
      // A remembered correction decides, also "not a grocery item": no AI pass.
      if (m.itemId) {
        line.itemId = m.itemId
        line.matchConfidence = m.confidence
      }
    } else if (m.itemId) {
      line.itemId = m.itemId
      line.matchConfidence = m.confidence
    } else if (!(prev?.matchedText === text)) {
      unmatched.push({ id: line.id, text })
    }
  }

  // 2. Only unmatched lines go to the AI. Offline or on error they stay unmatched.
  if (unmatched.length && online()) {
    try {
      const links = await withTimeout(linkIngredients(unmatched, lang))
      for (const link of links) {
        const line = lines.find((l) => l.id === link.id)
        if (line && link.itemId && link.confidence >= MATCH_THRESHOLD && CATALOG_IDS.has(link.itemId)) {
          line.itemId = link.itemId
          line.matchConfidence = link.confidence
        }
      }
    } catch {
      /* lines stay unmatched */
    }
  }

  // 3. Tags: a manual recipe without tags asks the AI; the effort falls back to the total time.
  const hasTags = Object.values(recipe.tags).some(Boolean)
  if (recipe.sourceType === 'manual' && !hasTags && online()) {
    try {
      const tags: RecipeTags = await withTimeout(fetchTags({ title: recipe.title, ingredients: lines.map((l) => l.rawText) }, lang))
      recipe.tags = { ...tags, ...recipe.tags }
    } catch {
      /* fall back below */
    }
  }
  if (!recipe.tags.effort) {
    const e = effortFromTime(recipe.totalTime)
    if (e) recipe.tags.effort = e
  }

  // Ids sort in line order, so the lines read back in the order they were saved.
  lines.forEach((l, i) => { l.id = `${id}-${String(i).padStart(3, '0')}` })
  await saveRecipe(recipe, lines)
  return id
}

/** Best weekday of the current week for a recipe, with its reason. */
export async function suggestDay(recipeId: string, _lang: Language): Promise<Suggestion | undefined> {
  const [recipes, lines, pantry, dayProfiles, plans] = await Promise.all([
    db.recipes.toArray(),
    db.ingredientLines.toArray(),
    db.pantryItems.where('state').equals('in stock').toArray(),
    db.dayProfiles.toArray(),
    db.weekPlans.toArray(),
  ])
  const weekStart = weekStartFor(new Date(), navigator.language)
  const plan: WeekPlan = plans.find((p) => p.weekStart === weekStart) ?? { weekStart, days: [] }
  return bestDayForRecipe(
    { recipes, lines, inStock: new Set(pantry.map((p) => p.itemId)), isPerishable: (id) => PERISHABLE.has(id), dayProfiles, plan },
    recipeId,
  )
}
