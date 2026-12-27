// Save flow for the review screen: local matching, AI linking and tags only when online, then one transaction.
import { fetchTags, linkIngredients } from '../../api/client'
import { db } from '../../db/db'
import { saveRecipe } from '../../db/recipes'
import { getSettings } from '../../db/settings'
import type { Language } from '../../i18n/core'
import { CATALOG } from '../../domain/catalog'
import { effortFromTime } from '../../domain/effort'
import { linkLine, loadOverrides, setLineLinks } from '../../db/links'
import { MATCH_THRESHOLD } from '../../domain/match'
import { weekStartFor } from '../../domain/rotation'
import { bestDayForRecipe, type Suggestion } from '../../domain/suggest'
import type { IngredientLine, RecipeTags, WeekPlan } from '../../db/types'
import { toLines, toRecipe, type RecipeDraft } from './draft'

const CATALOG_IDS = new Set(CATALOG.map((c) => c.id))
const PERISHABLE = new Set(CATALOG.filter((c) => c.perishable).map((c) => c.id))

/** AI help is optional at save time: stop waiting after a few seconds. */
const AI_WAIT_MS = 8000
const withTimeout = <T,>(p: Promise<T>): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), AI_WAIT_MS))])

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false

/** The first save online shows what the AI gets. */
export const needsAiNotice = async (): Promise<boolean> => online() && (await getSettings()).aiOnSave === undefined

export async function saveDraft(draft: RecipeDraft, lang: Language): Promise<string> {
  const id = draft.id ?? crypto.randomUUID()
  const recipe = toRecipe(draft, id)
  const lines = toLines(draft, id)
  const byId = new Map(draft.lines.map((l) => [l.id ?? '', l]))
  const ai = online() && (await getSettings()).aiOnSave === true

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

  // 2. Only unmatched lines go to the AI. Offline, switched off or on error they stay unmatched.
  if (unmatched.length && ai) {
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
  if (recipe.sourceType === 'manual' && !hasTags && ai) {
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

/**
 * Match again (nutrition: a label that could not be worked out, or looks wrong). Lines without a link get the local matcher,
 * then the same AI link call as at save. A line a correction marked "not a grocery item" stays as it is.
 * Throws when the AI call fails, so the screen can say why; local matches are stored first.
 */
export async function matchAgain(lines: readonly IngredientLine[], lang: Language): Promise<{ matched: number; tried: number }> {
  const overrides = await loadOverrides()
  const open = lines.filter((l) => !l.itemId && (l.itemText ?? '').trim() && !linkLine(l.itemText!, { unit: l.unit, note: l.note }, overrides).overridden)
  const found: { id: string; itemId: string; confidence: number }[] = []
  const rest: { id: string; text: string }[] = []
  for (const l of open) {
    const m = linkLine(l.itemText!, { unit: l.unit, note: l.note }, overrides)
    if (m.itemId) found.push({ id: l.id, itemId: m.itemId, confidence: m.confidence })
    else rest.push({ id: l.id, text: l.itemText! })
  }
  await setLineLinks(found)
  if (rest.length) {
    const links = await withTimeout(linkIngredients(rest, lang))
    const ai = links.filter((k) => k.itemId && k.confidence >= MATCH_THRESHOLD && CATALOG_IDS.has(k.itemId) && rest.some((r) => r.id === k.id))
    await setLineLinks(ai.map((k) => ({ id: k.id, itemId: k.itemId!, confidence: k.confidence })))
    found.push(...ai.map((k) => ({ id: k.id, itemId: k.itemId!, confidence: k.confidence })))
  }
  return { matched: found.length, tried: open.length }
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
