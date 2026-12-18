// Data access for the Week tab: current WeekPlan, rollover, rotation persistence.
import { db } from './db'
import type { RotationSlot, WeekPlan } from './types'
import { addDays, toDateKey, closeWeek, isoWeekday, firstWeekday, proposeWeek, weekStartFor } from '../domain/rotation'

/** Pure rollover: close every unclosed past week in order, then propose the new week from the advanced slots. */
export function rollWeek(
  slots: readonly RotationSlot[],
  pastPlans: readonly WeekPlan[],
  weekStart: string,
): { slots: RotationSlot[]; closed: string[]; closedPlans: WeekPlan[]; plan: WeekPlan } {
  let next = [...slots]
  const closed: string[] = []
  const closedPlans: WeekPlan[] = []
  const open = pastPlans.filter((p) => !p.closed && p.weekStart < weekStart).sort((a, b) => a.weekStart.localeCompare(b.weekStart))
  for (const p of open) {
    next = closeWeek(next, { weekStart: p.weekStart, days: p.proposal ?? p.days }, p)
    closed.push(p.weekStart)
    closedPlans.push({ ...p, closed: true, days: p.days.map((d) => (d.recipeId && d.status === 'planned' ? { ...d, status: 'cooked' as const } : d)) })
  }
  const proposed = proposeWeek(next, weekStart)
  return { slots: next, closed, closedPlans, plan: { ...proposed, proposal: proposed.days } }
}

/**
 * Epoch ms of the last time each recipe was cooked, from stored plans: days with status `cooked`, plus planned days before today
 * (a past day of the current week is not rolled over yet). Skipped days do not count.
 */
export function lastCookedFrom(plans: readonly WeekPlan[], now: Date, locale: string): Record<string, number> {
  const first = firstWeekday(locale)
  const today = toDateKey(now)
  const out: Record<string, number> = {}
  for (const p of plans) {
    for (const d of p.days) {
      if (!d.recipeId || d.status === 'skipped') continue
      const key = addDays(p.weekStart, (d.weekday - first + 7) % 7)
      if (d.status !== 'cooked' && key >= today) continue
      const [y, m, day] = key.split('-').map(Number)
      const at = new Date(y, m - 1, day, 12).getTime()
      if (at > (out[d.recipeId] ?? -Infinity)) out[d.recipeId] = at
    }
  }
  return out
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
      await db.weekPlans.bulkPut(rolled.closedPlans)
    }
    await db.weekPlans.put(rolled.plan)
    return rolled.plan
  })
}
