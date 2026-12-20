// Inputs for the nutrition calculation: all recipes and all ingredient lines, live. Nothing is read while the feature is off.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { IngredientLine, Leftover, Recipe } from './types'

export function useNutritionInputs(enabled: boolean): { recipes: Recipe[]; lines: IngredientLine[]; loaded: boolean } {
  const res = useLiveQuery(
    async () => (enabled ? { recipes: await db.recipes.toArray(), lines: await db.ingredientLines.toArray() } : { recipes: [], lines: [] }),
    [enabled],
  )
  return { recipes: res?.recipes ?? EMPTY_RECIPES, lines: res?.lines ?? EMPTY_LINES, loaded: res !== undefined }
}

const EMPTY_RECIPES: Recipe[] = []
const EMPTY_LINES: IngredientLine[] = []

/** The same inputs, read once (no hook): for the balance provider of the week functions. Leftovers are included, closed ones too (a past day still names its leftover). */
export async function readNutritionInputs(): Promise<{ recipes: Recipe[]; lines: IngredientLine[]; leftovers: Leftover[] }> {
  const [recipes, lines, leftovers] = await Promise.all([db.recipes.toArray(), db.ingredientLines.toArray(), db.leftovers.toArray()])
  return { recipes, lines, leftovers }
}
