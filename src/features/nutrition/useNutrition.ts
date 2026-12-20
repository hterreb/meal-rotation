// One hook for everything nutrition on screen: facts, rating and status of every recipe (nutrition spec §4-§6, §9).
// Computed once per change of recipes, lines, language or table; the lookups are map reads.
import { useEffect, useMemo, useState } from 'react'
import { useNutritionInputs } from '../../db/nutrition'
import { useSettings } from '../../db/settings'
import type { CompositionTable, NutritionFacts, NutritionSettings } from '../../db/types'
import { roundEnergy, tableFor, type Rating } from '../../domain/nutrition'
import type { NutritionLabel } from '../../domain/nutrition'
import { useLanguage } from '../../i18n'
import { computeEntries, type NutritionEntry, type NutritionStatus } from './compute'
import { loadNutritionData, type LoadedNutritionData } from './data'

export type { NutritionEntry, NutritionStatus } from './compute'

/** What <NutritionCapsule> needs. kcal is left out when calories are hidden. */
export interface CapsuleProps {
  label: NutritionLabel
  kcal?: number
  /** Show the calories as text next to the capsule (cards: only when the user switched it on). */
  showKcal?: boolean
}

export interface UseNutrition {
  /** The feature is on. */
  on: boolean
  /** On, and the tables are loaded: ratings are final. */
  ready: boolean
  settings: NutritionSettings
  table: CompositionTable
  /** Where the values come from (the main table); undefined until loaded or when no table file exists. */
  source: LoadedNutritionData['source']
  entryOf(recipeId: string): NutritionEntry
  statusOf(recipeId: string): NutritionStatus
  factsOf(recipeId: string): NutritionFacts | undefined
  ratingOf(recipeId: string): Rating | undefined
  /** Props for <NutritionCapsule>, or undefined when there is nothing to show (off, no servings, not enough data). */
  capsuleOf(recipeId: string): CapsuleProps | undefined
}

export function useNutrition(): UseNutrition {
  const s = useSettings()
  const lang = useLanguage()
  const settings = s.nutrition
  const on = s.loaded && settings.enabled
  const table = tableFor(settings, lang)
  const { recipes, lines, loaded: inputsLoaded } = useNutritionInputs(on)
  const [loaded, setLoaded] = useState<{ table: CompositionTable; value: LoadedNutritionData }>()

  useEffect(() => {
    if (!on) return
    let alive = true
    void loadNutritionData(table).then((d) => { if (alive) setLoaded({ table, value: d }) })
    return () => { alive = false }
  }, [on, table])
  // A table that is not loaded yet counts as loading, also right after a table switch.
  const ready = on && inputsLoaded && loaded?.table === table ? loaded.value : undefined

  const entries = useMemo(() => {
    if (!on || !ready) return new Map<string, NutritionEntry>()
    return computeEntries(recipes, lines, ready.data)
  }, [on, ready, recipes, lines])

  return useMemo<UseNutrition>(() => {
    const entryOf = (id: string): NutritionEntry => (!on ? { status: 'off' } : !ready ? { status: 'loading' } : entries.get(id) ?? { status: 'loading' })
    return {
      on,
      ready: !!ready,
      settings,
      table,
      source: ready?.source,
      entryOf,
      statusOf: (id) => entryOf(id).status,
      factsOf: (id) => entryOf(id).facts,
      ratingOf: (id) => entryOf(id).rating,
      capsuleOf: (id) => {
        const e = entryOf(id)
        if (!e.rating || !e.facts) return undefined
        return {
          label: e.rating.label,
          kcal: settings.hideCalories ? undefined : roundEnergy(e.facts.energyKcal),
          showKcal: settings.showCaloriesOnCards && !settings.hideCalories,
        }
      },
    }
  }, [on, ready, entries, settings, table])
}
