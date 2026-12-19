import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { useSettings, type SettingsValues } from '../../db/settings'
import { ensureWeek, lastCookedFrom } from '../../db/week'
import type { DayProfile, IngredientLine, Leftover, Recipe, RotationSlot, SuggestionFeedback, WeekPlan } from '../../db/types'
import { toDateKey, weekStartFor } from '../../domain/rotation'

export interface WeekData {
  settings: SettingsValues
  now: Date
  locale: string
  plan: WeekPlan
  slots: RotationSlot[]
  recipes: Recipe[]
  lines: IngredientLine[]
  inStock: Set<string>
  profiles: DayProfile[]
  feedback: SuggestionFeedback[]
  /** Every leftover, closed ones too: a day that was eaten still names its leftover. Open ones have no closedAt. */
  leftovers: Leftover[]
  /** Every week plan, as stored. Leftovers can be planned in a later week. */
  allPlans: WeekPlan[]
  /** Epoch ms of the last time each recipe was cooked. */
  lastCooked: Record<string, number>
}

/** Everything the Week tab reads, live. Returns undefined until the first load has finished. */
export function useWeekData(): WeekData | undefined {
  const settings = useSettings()
  const locale = typeof navigator === 'undefined' ? 'en' : navigator.language
  const [now, setNow] = useState(() => new Date())
  const weekStart = weekStartFor(now, locale)

  useEffect(() => {
    void ensureWeek(now, locale)
    // `weekStart` is the key: a new week creates a new plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart, locale])

  useEffect(() => {
    const tick = () => setNow((prev) => (toDateKey(new Date()) === toDateKey(prev) ? prev : new Date()))
    const id = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  const plan = useLiveQuery(() => db.weekPlans.get(weekStart), [weekStart])
  const slots = useLiveQuery(() => db.rotationSlots.toArray(), [])
  const recipes = useLiveQuery(() => db.recipes.toArray(), [])
  const lines = useLiveQuery(() => db.ingredientLines.toArray(), [])
  const pantry = useLiveQuery(() => db.pantryItems.where('state').equals('in stock').toArray(), [])
  const profiles = useLiveQuery(() => db.dayProfiles.toArray(), [])
  const feedback = useLiveQuery(() => db.suggestionFeedback.toArray(), [])
  const leftovers = useLiveQuery(() => db.leftovers.toArray(), [])
  const allPlans = useLiveQuery(() => db.weekPlans.toArray(), [])

  const { suggestionsOn, planningDay } = settings
  return useMemo(() => {
    if (!plan || !slots || !recipes || !lines || !pantry || !profiles || !feedback || !allPlans || !leftovers) return undefined
    return {
      settings: { ...settings, suggestionsOn, planningDay }, now, locale, plan, slots, recipes, lines, profiles, feedback, leftovers, allPlans, lastCooked: lastCookedFrom(allPlans, now, locale),
      inStock: new Set(pantry.map((p) => p.itemId)),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestionsOn, planningDay, now, locale, plan, slots, recipes, lines, pantry, profiles, feedback, leftovers, allPlans])
}
