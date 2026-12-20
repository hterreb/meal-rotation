// The BalanceInput of the week (nutrition spec §8): one builder for screens and for the db week functions.
// Called inside the week functions' transactions too (db/week.ts TABLES covers the tables it reads). `balanceFrom` is pure. `loadBalanceInput` is the async provider registered with setBalanceProvider (src/App.tsx).
import Dexie from 'dexie'
import { getSettings } from '../../db/settings'
import { readNutritionInputs } from '../../db/nutrition'
import type { Leftover, NutritionFacts, PlannedDay, Recipe } from '../../db/types'
import type { BalanceInput } from '../../domain/balance'
import { tableFor, type Rating } from '../../domain/nutrition'
import { detectLanguage } from '../../i18n'
import { computeEntries } from './compute'
import { loadNutritionData } from './data'

export interface BalanceSource {
  ratingOf: (recipeId: string) => Rating | undefined
  factsOf: (recipeId: string) => NutritionFacts | undefined
  recipes: readonly Recipe[]
  leftovers: readonly Leftover[]
  checksOff: BalanceInput['checksOff']
}

/** A leftover day serves its leftover's recipe; a recipe day its own. */
export function balanceFrom(s: BalanceSource): BalanceInput {
  const recipeById = new Map(s.recipes.map((r) => [r.id, r]))
  const leftoverById = new Map(s.leftovers.map((l) => [l.id, l]))
  return {
    recipeIdOf: (d: PlannedDay) => d.recipeId ?? (d.leftoverId ? leftoverById.get(d.leftoverId)?.recipeId : undefined),
    ratingOf: s.ratingOf,
    factsOf: s.factsOf,
    recipeOf: (id) => recipeById.get(id),
    checksOff: s.checksOff,
  }
}

/** Reads the settings and the data each time it is called, so a settings change takes effect at the next roll or read. Undefined when nutrition or balanced order is off. */
export async function loadBalanceInput(): Promise<BalanceInput | undefined> {
  const settings = await getSettings()
  const n = settings.nutrition
  if (!n.enabled || !n.balancedOrder) return undefined
  const { recipes, lines, leftovers } = await readNutritionInputs()
  // The week functions call this inside a Dexie transaction. waitFor keeps it open while the table file loads (outside a transaction it just awaits).
  const { data } = await Dexie.waitFor(loadNutritionData(tableFor(n, settings.language ?? detectLanguage())))
  const entries = computeEntries(recipes, lines, data)
  return balanceFrom({
    ratingOf: (id) => entries.get(id)?.rating,
    factsOf: (id) => entries.get(id)?.facts,
    recipes,
    leftovers,
    checksOff: n.checksOff,
  })
}
