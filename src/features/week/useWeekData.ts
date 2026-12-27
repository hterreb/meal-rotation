import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, StorageError } from '../../db/db'
import { useSettings, type SettingsValues } from '../../db/settings'
import { cookedByWeekday, ensureWeek, lastCookedFrom } from '../../db/week'
import type { CookedBatch, DayProfile, IngredientLine, Leftover, Recipe, RotationSlot, SuggestionFeedback, WeekPlan } from '../../db/types'
import type { BalanceInput } from '../../domain/balance'
import { toDateKey, weekStartFor } from '../../domain/rotation'
import { balanceFrom, useNutrition, type UseNutrition } from '../nutrition'
import { boardWeeks, HORIZON_WEEKS, weeksBetween, type BoardWeek } from '../../domain/weeks'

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
  /** Served count per `${recipeId}:${weekday}`, for the habit factor. */
  cookedOnWeekday: Record<string, number>
  /** Cooked batches (history of leftovers and extra cooking). */
  batches: CookedBatch[]
  /** Oldest first: the first recorded week ... as far ahead as asked for (at least HORIZON_WEEKS, and past the furthest stored row). Upcoming weeks have computed days. */
  weeks: BoardWeek[]
  /** One useNutrition for the screen. */
  nutrition: UseNutrition
  /** Nutrition context for suggestions, the week score and the swap: set when nutrition is on and the tables are loaded. Balanced order uses it only with `balancedOrder`. */
  balance?: BalanceInput
}

/** Everything the Week tab reads, live. Returns undefined until the first load has finished. */
/** `horizon` = weeks to compute ahead; there is no limit, the board asks for one more than it shows. */
export function useWeekData(horizon = HORIZON_WEEKS): WeekData | undefined {
  const settings = useSettings()
  const nutrition = useNutrition()
  const locale = typeof navigator === 'undefined' ? 'en' : navigator.language
  const [now, setNow] = useState(() => new Date())
  const weekStart = weekStartFor(now, locale)

  const [failed, setFailed] = useState<StorageError>()
  if (failed) throw failed

  useEffect(() => {
    ensureWeek(now, locale).catch((e) => setFailed(new StorageError(e)))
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
  const batches = useLiveQuery(() => db.cookedBatches.toArray(), [])

  const { suggestionsOn, planningDay } = settings
  const { on: nutritionOn, ready: nutritionReady, settings: nutritionSettings } = nutrition
  const balance = useMemo<BalanceInput | undefined>(
    () => (nutritionOn && nutritionReady && recipes && leftovers
      ? balanceFrom({ ratingOf: nutrition.ratingOf, factsOf: nutrition.factsOf, recipes, leftovers, checksOff: nutritionSettings.checksOff })
      : undefined),
    // `nutrition` changes with every rating change; its parts are the dependencies that matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nutrition, recipes, leftovers],
  )
  const boardBalance = balance && nutritionSettings.balancedOrder ? balance : undefined
  return useMemo(() => {
    if (!plan || !slots || !recipes || !lines || !pantry || !profiles || !feedback || !allPlans || !leftovers || !batches) return undefined
    return {
      settings: { ...settings, suggestionsOn, planningDay }, nutrition, balance, now, locale, plan, slots, recipes, lines, profiles, feedback, leftovers, allPlans, batches, lastCooked: lastCookedFrom(allPlans, now, locale, batches),
      cookedOnWeekday: cookedByWeekday(allPlans, now, locale),
      weeks: boardWeeks({ slots, plans: allPlans, currentWeekStart: weekStart, horizon: Math.max(horizon, HORIZON_WEEKS, ...allPlans.map((p) => weeksBetween(weekStart, p.weekStart))), balance: boardBalance }),
      inStock: new Set(pantry.map((p) => p.itemId)),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestionsOn, planningDay, settings.rotationHintOff, now, locale, plan, slots, recipes, lines, pantry, profiles, feedback, leftovers, allPlans, batches, horizon, nutrition, balance, boardBalance])
}
