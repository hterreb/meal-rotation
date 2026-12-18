// Data access for the Week tab: current WeekPlan, rollover, rotation persistence.
import { db } from './db'
import type { RotationSlot, WeekPlan } from './types'
import { addDays, closeWeek, isoWeekday, firstWeekday, proposeWeek, weekStartFor } from '../domain/rotation'

/** Pure rollover: close every unclosed past week in order, then propose the new week from the advanced slots. */
export function rollWeek(
  slots: readonly RotationSlot[],
  pastPlans: readonly WeekPlan[],
  weekStart: string,
): { slots: RotationSlot[]; closed: string[]; plan: WeekPlan } {
  let next = [...slots]
  const closed: string[] = []
  const open = pastPlans.filter((p) => !p.closed && p.weekStart < weekStart).sort((a, b) => a.weekStart.localeCompare(b.weekStart))
  for (const p of open) {
    next = closeWeek(next, { weekStart: p.weekStart, days: p.proposal ?? p.days }, p)
    closed.push(p.weekStart)
  }
  const proposed = proposeWeek(next, weekStart)
  return { slots: next, closed, plan: { ...proposed, proposal: proposed.days } }
}

/** Next week's proposal: the rotation as it will stand once this week is closed. Not stored. */
export function proposeNext(slots: readonly RotationSlot[], plan: WeekPlan): WeekPlan {
  const closed = closeWeek(slots, { weekStart: plan.weekStart, days: plan.proposal ?? plan.days }, plan)
  return proposeWeek(closed, addDays(plan.weekStart, 7))
}

/** True from the planning day on (spec §4): the day of the week where next week's proposal appears. */
export function isPlanningTime(now: Date, weekStart: string, planningDay: number, locale: string): boolean {
  const first = firstWeekday(locale)
  const planOffset = (planningDay - first + 7) % 7
  const todayOffset = (isoWeekday(now) - first + 7) % 7
  return weekStartFor(now, locale) === weekStart && todayOffset >= planOffset
}

export async function saveSlots(slots: readonly RotationSlot[]): Promise<void> {
  await db.transaction('rw', db.rotationSlots, async () => {
    await db.rotationSlots.clear()
    await db.rotationSlots.bulkPut(slots.filter((s) => s.recipeIds.length > 0))
  })
}

export async function savePlan(plan: WeekPlan): Promise<void> {
  await db.weekPlans.put(plan)
}

/** Get or create the plan for the week that contains `now`. Rolls the previous week over on first call. */
export async function ensureWeek(now: Date, locale: string): Promise<WeekPlan> {
  const weekStart = weekStartFor(now, locale)
  return db.transaction('rw', db.weekPlans, db.rotationSlots, async () => {
    const existing = await db.weekPlans.get(weekStart)
    if (existing) return existing
    const [slots, past] = await Promise.all([db.rotationSlots.toArray(), db.weekPlans.where('weekStart').below(weekStart).toArray()])
    const rolled = rollWeek(slots, past, weekStart)
    if (rolled.closed.length > 0) {
      await db.rotationSlots.clear()
      await db.rotationSlots.bulkPut(rolled.slots.filter((s) => s.recipeIds.length > 0))
      for (const key of rolled.closed) await db.weekPlans.update(key, { closed: true })
    }
    await db.weekPlans.put(rolled.plan)
    return rolled.plan
  })
}
