// The one place that turns recipes + ingredient lines + table data into facts, rating and status per recipe (nutrition spec §4-§6).
// Used by the hook (screens) and by the balance loader (db week functions), so both see the same ratings.
import type { IngredientLine, NutritionFacts, NutritionNote, Recipe } from '../../db/types'
import { nutritionFacts, rateRecipe, type NutritionData, type Rating } from '../../domain/nutrition'

/** off: feature off. loading: tables not loaded yet. */
export type NutritionStatus = 'off' | 'loading' | 'ok' | 'noServings' | 'notEnoughData'

export interface NutritionEntry {
  status: NutritionStatus
  facts?: NutritionFacts
  rating?: Rating
  saltAssumed?: boolean
  /** notEnoughData: the lines that could not be counted (nutrition spec §6). */
  notes?: NutritionNote[]
}

export function computeEntries(recipes: readonly Recipe[], lines: readonly IngredientLine[], data: NutritionData): Map<string, NutritionEntry> {
  const map = new Map<string, NutritionEntry>()
  const byRecipe = new Map<string, IngredientLine[]>()
  for (const l of lines) {
    const list = byRecipe.get(l.recipeId)
    if (list) list.push(l)
    else byRecipe.set(l.recipeId, [l])
  }
  for (const r of recipes) {
    const res = nutritionFacts(r, byRecipe.get(r.id) ?? [], data)
    if (res.status !== 'ok') { map.set(r.id, res.status === 'notEnoughData' ? { status: res.status, notes: res.notes } : { status: res.status }); continue }
    const rating = rateRecipe(res.facts, res.facts.vegetableGrams)
    // No serving weight: the per-100 g levels cannot be worked out, so there is no label (§5).
    map.set(r.id, rating ? { status: 'ok', facts: res.facts, rating, saltAssumed: res.saltAssumed } : { status: 'notEnoughData', notes: res.facts.assumptions })
  }
  return map
}
