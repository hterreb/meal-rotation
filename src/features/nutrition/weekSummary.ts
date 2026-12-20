// What the week title row shows (nutrition spec §7). Pure: the numbers come from domain/nutrition, this only gathers them.
import type { BalanceCheck, PlannedDay } from '../../db/types'
import type { BalanceInput } from '../../domain/balance'
import { balanceChecks, weekNutrition, type NutritionLabel } from '../../domain/nutrition'

export interface WeekSummary {
  /** Planned dinners (a leftover counts once). 0 = nothing to say about the week. */
  dinners: number
  /** Unset below three labelled dinners. */
  score?: number
  label?: NutritionLabel
  split: Record<NutritionLabel, number>
  checks: { check: BalanceCheck; met: boolean }[]
  met: number
}

export function summariseWeek(days: readonly PlannedDay[], b: BalanceInput): WeekSummary {
  const week = weekNutrition({ days, recipeIdOf: b.recipeIdOf, ratingOf: b.ratingOf })
  const checks = balanceChecks({ days, recipeIdOf: b.recipeIdOf, factsOf: b.factsOf, recipeOf: b.recipeOf, checksOff: b.checksOff })
  const dinners = days.filter((d) => d.status !== 'skipped' && b.recipeIdOf(d)).length
  return { dinners, score: week.score, label: week.label, split: week.split, checks, met: checks.filter((c) => c.met).length }
}

/** A past week as it was eaten: a day not cooked is not a dinner; "something else" counts with the recipe that was cooked instead (weeks spec §7). */
export function pastDinners(days: readonly PlannedDay[]): PlannedDay[] {
  return days.map((d) => {
    if (d.status === 'notCooked') return { ...d, status: 'skipped' as const }
    if (d.status !== 'other') return d
    const id = d.cookedInstead?.recipeId
    return id ? { weekday: d.weekday, recipeId: id, status: 'cooked' as const } : { ...d, status: 'skipped' as const }
  })
}

/** One decimal, with the language's decimal mark. */
export const formatScore = (n: number, lang: string): string => (lang === 'de' ? n.toFixed(1).replace('.', ',') : n.toFixed(1))
