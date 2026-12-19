// Pure weekly-rotation logic (spec §4). No Dexie, no React. All edits return new objects.
import type { PlannedDay, RotationSlot, Weekday, WeekPlan } from '../db/types'

export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7]

// ---------- dates ----------

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date as 'YYYY-MM-DD'. */
export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** ISO weekday (Monday = 1) of a date. */
export function isoWeekday(d: Date): Weekday {
  return (d.getDay() === 0 ? 7 : d.getDay()) as Weekday
}

/** First day of the week for a locale as ISO weekday. Falls back to Monday. */
export function firstWeekday(locale: string): Weekday {
  try {
    const loc = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number }
      weekInfo?: { firstDay: number }
    }
    const info = typeof loc.getWeekInfo === 'function' ? loc.getWeekInfo() : loc.weekInfo
    const first = info?.firstDay
    if (typeof first === 'number' && first >= 1 && first <= 7) return first as Weekday
  } catch {
    // invalid locale tag: fall through to Monday
  }
  return 1
}

/** 'YYYY-MM-DD' of the first day of the week that contains `date`. */
export function weekStartFor(date: Date, locale: string): string {
  const back = (isoWeekday(date) - firstWeekday(locale) + 7) % 7
  return toDateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() - back))
}

/** 'YYYY-MM-DD' of the date `offset` days after `weekStart` (use for the Nth day card). */
export function addDays(weekStart: string, offset: number): string {
  const d = fromDateKey(weekStart)
  return toDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset))
}

// ---------- proposal ----------

/** The recipe a slot serves next, or undefined for an empty slot. */
export function nextRecipeId(slot: RotationSlot): string | undefined {
  const n = slot.recipeIds.length
  return n === 0 ? undefined : slot.recipeIds[((slot.nextIndex % n) + n) % n]
}

/** One recipe per weekday from each slot's next pointer. Weekdays without recipes stay free. Days are in ISO order. */
export function proposeWeek(slots: readonly RotationSlot[], weekStart: string): WeekPlan {
  const days: PlannedDay[] = WEEKDAYS.map((weekday) => {
    const slot = slots.find((s) => s.weekday === weekday)
    const recipeId = slot && nextRecipeId(slot)
    return recipeId ? { weekday, recipeId, status: 'planned' } : { weekday, status: 'planned' }
  })
  return { weekStart, days }
}

// ---------- rotation edits ----------

function slotFor(slots: readonly RotationSlot[], weekday: Weekday): RotationSlot {
  return slots.find((s) => s.weekday === weekday) ?? { id: `slot-${weekday}`, weekday, recipeIds: [], nextIndex: 0 }
}

function withSlot(slots: readonly RotationSlot[], next: RotationSlot): RotationSlot[] {
  return slots.some((s) => s.weekday === next.weekday)
    ? slots.map((s) => (s.weekday === next.weekday ? next : s))
    : [...slots, next]
}

/** Rebuild a slot's list and keep the pointer on `keepNext` (or the given fallback index). */
function rebuild(slot: RotationSlot, recipeIds: string[], keepNext: string | undefined, fallback: number): RotationSlot {
  let nextIndex = keepNext === undefined ? -1 : recipeIds.indexOf(keepNext)
  if (nextIndex < 0) nextIndex = recipeIds.length === 0 ? 0 : Math.min(Math.max(fallback, 0), recipeIds.length - 1)
  return { ...slot, recipeIds, nextIndex }
}

/** Add a recipe to a weekday (default: end of the list). A recipe sits on a weekday at most once. */
export function addRecipe(slots: readonly RotationSlot[], weekday: Weekday, recipeId: string, index?: number): RotationSlot[] {
  const slot = slotFor(slots, weekday)
  if (slot.recipeIds.includes(recipeId)) return [...slots]
  const keep = nextRecipeId(slot)
  const ids = [...slot.recipeIds]
  ids.splice(index === undefined ? ids.length : Math.min(Math.max(index, 0), ids.length), 0, recipeId)
  return withSlot(slots, rebuild(slot, ids, keep, 0))
}

/** Remove a recipe from a weekday. If it was next, the recipe after it becomes next. */
export function removeRecipe(slots: readonly RotationSlot[], weekday: Weekday, recipeId: string): RotationSlot[] {
  const slot = slots.find((s) => s.weekday === weekday)
  if (!slot) return [...slots]
  const at = slot.recipeIds.indexOf(recipeId)
  if (at < 0) return [...slots]
  const wasNext = nextRecipeId(slot) === recipeId
  const ids = slot.recipeIds.filter((id) => id !== recipeId)
  const keep = wasNext ? ids[at % (ids.length || 1)] : nextRecipeId(slot)
  return withSlot(slots, rebuild(slot, ids, keep, 0))
}

/** Change the serving order inside one weekday. The same recipe stays next. */
export function reorderRecipe(slots: readonly RotationSlot[], weekday: Weekday, fromIndex: number, toIndex: number): RotationSlot[] {
  const slot = slots.find((s) => s.weekday === weekday)
  if (!slot || fromIndex < 0 || fromIndex >= slot.recipeIds.length) return [...slots]
  const keep = nextRecipeId(slot)
  const ids = [...slot.recipeIds]
  const [moved] = ids.splice(fromIndex, 1)
  ids.splice(Math.min(Math.max(toIndex, 0), ids.length), 0, moved)
  return withSlot(slots, rebuild(slot, ids, keep, 0))
}

/** Move a recipe to another weekday. If the target already holds it, it is only removed from the source. */
export function moveToWeekday(
  slots: readonly RotationSlot[],
  from: Weekday,
  to: Weekday,
  recipeId: string,
  toIndex?: number,
): RotationSlot[] {
  if (from === to) return [...slots]
  return addRecipe(removeRecipe(slots, from, recipeId), to, recipeId, toIndex)
}

// ---------- week close-out ----------

/** Recipes served by a final plan (weeks spec §5): a planned or cooked recipe day (an unticked day counts), or an `other` day whose cookedInstead is that recipe. */
export function servedRecipes(plan: Pick<WeekPlan, 'days'>): Set<string> {
  const out = new Set<string>()
  for (const d of plan.days) {
    if (d.recipeId && (d.status === 'cooked' || d.status === 'planned')) out.add(d.recipeId)
    else if (d.status === 'other' && d.cookedInstead?.recipeId) out.add(d.cookedInstead.recipeId)
  }
  return out
}

/** Prune ids no longer in the list; while the next recipe is out of turn, drop it from the set and advance. Omits the field when empty. */
function normalise(slot: RotationSlot): RotationSlot {
  const n = slot.recipeIds.length
  const out = new Set((slot.servedOutOfTurn ?? []).filter((id) => slot.recipeIds.includes(id)))
  let at = n === 0 ? 0 : ((slot.nextIndex % n) + n) % n
  for (let i = 0; i < n && out.has(slot.recipeIds[at]); i++) {
    out.delete(slot.recipeIds[at])
    at = (at + 1) % n
  }
  const { servedOutOfTurn: _, ...rest } = slot
  return { ...rest, nextIndex: at, ...(out.size > 0 && { servedOutOfTurn: [...out] }) }
}

/**
 * Advance pointers when a week ends (weeks spec §5, "Rotation order"). Per slot, with P = the proposal's recipe for its weekday:
 * 1. P served and next: the pointer moves on by one. 2. Every other served recipe of the slot (also P when the pointer was elsewhere)
 * joins servedOutOfTurn and skips its next turn. 3. Normalise. A recipe whose day was skipped, not cooked or replaced stays next in line.
 */
export function closeWeek(slots: readonly RotationSlot[], proposal: WeekPlan, finalPlan: WeekPlan): RotationSlot[] {
  const served = servedRecipes(finalPlan)
  return slots.map((slot) => {
    const n = slot.recipeIds.length
    if (n === 0) return slot
    const p = proposal.days.find((d) => d.weekday === slot.weekday)?.recipeId
    let next = slot
    const out = new Set(slot.servedOutOfTurn ?? [])
    if (p && served.has(p) && nextRecipeId(slot) === p) next = { ...slot, nextIndex: (slot.recipeIds.indexOf(p) + 1) % n }
    for (const id of slot.recipeIds) if (served.has(id) && !(id === p && next !== slot)) out.add(id)
    return normalise({ ...next, servedOutOfTurn: [...out] })
  })
}

/** A past day was corrected to not cooked or something else: the recipe goes back to the front of its weekday's queue. */
export function requeueFront(slots: readonly RotationSlot[], weekday: Weekday, recipeId: string): RotationSlot[] {
  const slot = slots.find((s) => s.weekday === weekday)
  if (!slot) return [...slots]
  const out = new Set(slot.servedOutOfTurn ?? [])
  const n = slot.recipeIds.length
  const at = slot.recipeIds.indexOf(recipeId)
  const p = n === 0 ? 0 : ((slot.nextIndex % n) + n) % n
  // ponytail: a recipe served out of turn is still ahead of the pointer; it only loses its skip and comes at its own turn.
  if (at < 0 || at === p || out.has(recipeId)) {
    out.delete(recipeId)
    return withSlot(slots, normalise({ ...slot, servedOutOfTurn: [...out] }))
  }
  for (let i = (at + 1) % n; i !== p; i = (i + 1) % n) out.add(slot.recipeIds[i])
  out.delete(recipeId)
  return withSlot(slots, normalise({ ...slot, nextIndex: at, servedOutOfTurn: [...out] }))
}

/** A past day was corrected back to cooked: if the recipe is next again, it skips that turn. Otherwise nothing changes. */
export function markServedAgain(slots: readonly RotationSlot[], weekday: Weekday, recipeId: string): RotationSlot[] {
  const slot = slots.find((s) => s.weekday === weekday)
  if (!slot || nextRecipeId(slot) !== recipeId) return [...slots]
  return withSlot(slots, normalise({ ...slot, servedOutOfTurn: [...(slot.servedOutOfTurn ?? []), recipeId] }))
}

// ---------- plan helpers (This week only; never touch the rotation) ----------

function dayOf(plan: WeekPlan, weekday: Weekday): PlannedDay {
  return plan.days.find((d) => d.weekday === weekday) ?? { weekday, status: 'planned' }
}

function withDay(plan: WeekPlan, day: PlannedDay): WeekPlan {
  const days = plan.days.some((d) => d.weekday === day.weekday)
    ? plan.days.map((d) => (d.weekday === day.weekday ? day : d))
    : [...plan.days, day].sort((a, b) => a.weekday - b.weekday)
  return { ...plan, days }
}

/** A day holds a recipe or a leftover. A skipped day can still hold one. */
export const hasContent = (d: PlannedDay | undefined): boolean => !!d && (!!d.recipeId || !!d.leftoverId)

/** Free = nothing on it and not skipped. A leftover day is taken (leftovers spec §8). */
export const isFreeDay = (d: PlannedDay | undefined): boolean => !hasContent(d) && d?.status !== 'skipped'

/** Swap two days' content (recipe or leftover, and status). A free day simply takes the card. */
export function swapDays(plan: WeekPlan, a: Weekday, b: Weekday): WeekPlan {
  if (a === b) return plan
  const da = dayOf(plan, a)
  const db = dayOf(plan, b)
  if (da.status === 'cooked' || db.status === 'cooked') return plan // a done day stays where it is
  return withDay(withDay(plan, { ...db, weekday: a }), { ...da, weekday: b })
}

/** Put a recipe on a day, replacing what was there. Un-skips the day. */
export function placeRecipe(plan: WeekPlan, weekday: Weekday, recipeId: string): WeekPlan {
  return withDay(plan, { weekday, recipeId, status: 'planned' })
}

/** Skip a day: no cooking, off the shopping list. A recipe stays on the day so Undo and unskip restore it; a leftover leaves it. */
export function skipDay(plan: WeekPlan, weekday: Weekday): WeekPlan {
  if (dayOf(plan, weekday).status === 'cooked') return plan
  // A skipped leftover day gives the leftover back (leftovers spec §8): unskip then gives a free day.
  const { leftoverId: _l, portionsPlanned: _p, portionsTaken: _t, ...rest } = dayOf(plan, weekday)
  return withDay(plan, { ...rest, status: 'skipped' })
}

export function unskipDay(plan: WeekPlan, weekday: Weekday): WeekPlan {
  const d = dayOf(plan, weekday)
  return d.status === 'skipped' ? withDay(plan, { ...d, status: 'planned' }) : plan
}
