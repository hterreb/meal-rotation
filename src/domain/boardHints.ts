// What the week board offers on top of the days: what to eat next, the rotation hint, and another recipe for a day. Pure.
import type { DateKey, Leftover, RotationSlot, Weekday } from '../db/types'
import { limitOf } from './leftovers'
import { bestDayForRecipe, type SuggestInput } from './suggest'

/** The open leftover with the soonest eat-by date that is not planned and not past. A frozen one has no date and is left out. */
export function eatNext(leftovers: readonly Leftover[], planned: ReadonlySet<string>, today: DateKey): { leftover: Leftover; eatBy: DateKey } | undefined {
  return leftovers
    .flatMap((leftover) => {
      const eatBy = limitOf(leftover)
      return !leftover.closedAt && !planned.has(leftover.id) && eatBy && eatBy >= today ? [{ leftover, eatBy }] : []
    })
    .sort((a, b) => a.eatBy.localeCompare(b.eatBy) || a.leftover.title.localeCompare(b.leftover.title))[0]
}

/** The first of `weekdays` whose rotation holds exactly one recipe, when there is another recipe to add to it. */
export function rotationHint(slots: readonly RotationSlot[], weekdays: readonly Weekday[], recipeIds: ReadonlySet<string>): { weekday: Weekday; recipeId: string } | undefined {
  if (recipeIds.size < 2) return undefined
  for (const weekday of weekdays) {
    const ids = slots.find((s) => s.weekday === weekday)?.recipeIds.filter((id) => recipeIds.has(id)) ?? []
    if (ids.length === 1) return { weekday, recipeId: ids[0] }
  }
  return undefined
}

/** The best recipe for a day instead of the one it has. Recipes the week does not hold yet come first; undefined when there is no other recipe. */
export function bestOtherRecipe(input: SuggestInput, weekday: Weekday, currentId: string | undefined): string | undefined {
  const others = input.recipes.filter((r) => r.id !== currentId)
  const taken = new Set(input.plan.days.filter((d) => d.weekday !== weekday && d.status !== 'skipped').map((d) => d.recipeId))
  const unused = others.filter((r) => !taken.has(r.id))
  // Score the day as if it were free, also a day that is over.
  const freed: SuggestInput = { ...input, today: undefined, plan: { ...input.plan, days: input.plan.days.map((d) => (d.weekday === weekday ? { weekday, status: 'planned' as const } : d)) } }
  let best: { id: string; score: number } | undefined
  for (const r of unused.length ? unused : others) {
    const score = bestDayForRecipe(freed, r.id, [weekday])?.score
    if (score !== undefined && (!best || score > best.score)) best = { id: r.id, score }
  }
  return best?.id
}
