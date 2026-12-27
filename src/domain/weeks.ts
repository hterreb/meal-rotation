// Pure logic for weeks ahead and history (weeks spec §4-§7). No Dexie, no React.
import type { CookedBatch, DateKey, PlannedDay, RotationSlot, Weekday, WeekPlan, WeekStage } from '../db/types'
import { balancedProposal, type BalanceInput } from './balance'
import { addDays, closeWeek, hasContent, isoWeekday, proposeWeek, weekStartFor, WEEKDAYS } from './rotation'

/** Weeks the board computes up front. Not a limit: any later week is computed on demand. */
export const HORIZON_WEEKS = 8
/** An outcome can be corrected this long after its week ended. */
export const CORRECTION_WEEKS = 4

/** Weeks between two week starts (b - a). */
export function weeksBetween(a: string, b: string): number {
  const ms = (k: string) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) }
  return Math.round((ms(b) - ms(a)) / (7 * 86_400_000))
}

/** The date of a weekday inside the week that starts on `weekStart` (the row's own first weekday, not the locale's). */
export const dateOfDay = (weekStart: string, weekday: Weekday, _locale?: string): DateKey => addDays(weekStart, (weekday - isoWeekday(new Date(`${weekStart}T12:00:00`)) + 7) % 7) // from the row itself: a week-start change must not shift old rows

/** The stored stage of a row; a row without one (written before v5) is read as the v5 upgrade would. */
export const stageOf = (p: WeekPlan): WeekStage => p.stage ?? (p.closed ? 'past' : p.proposal ? 'current' : 'upcoming')

/** The week ended less than CORRECTION_WEEKS ago: its outcomes can still be edited. */
export const canCorrect = (weekStart: string, today: DateKey): boolean => addDays(weekStart, 7 + CORRECTION_WEEKS * 7) > today

/** Strip the computed origin and balanced marker before a day is stored. */
export const storable = (d: PlannedDay): PlannedDay => { const { origin: _, balanced: __, ...rest } = d; return rest }

const sameDay = (a: PlannedDay, b: PlannedDay) => JSON.stringify(storable(a)) === JSON.stringify(storable(b))
const byWeekday = (a: PlannedDay, b: PlannedDay) => a.weekday - b.weekday

// ---------- forecast ----------

/**
 * The upcoming weeks 1..`weeks` after `current`, filled from the rotation (§3 "Forecast"). `slots` are the stored slots (the state at the
 * start of the current week), `current` the stored current plan, `upcoming` the stored fixed-day rows. Each week has seven days; a day
 * is origin 'fixed' (stored) or 'forecast'. `edit` may change each computed week before the next one is derived. A forecast day without a recipe is a free day.
 * With `balance` (nutrition spec §8, setting balancedOrder) each forecast day may take any favourite that has not had its turn this round (see balancedProposal);
 * such a day carries `balanced: true`. Fixed days are never touched, and rollWeek with the same `balance` builds the same days when the week becomes current.
 */
export function forecastWeeks(input: { slots: readonly RotationSlot[]; current: WeekPlan; upcoming: readonly WeekPlan[]; weeks: number; edit?: (computed: WeekPlan) => WeekPlan; balance?: BalanceInput }): WeekPlan[] {
  const out: WeekPlan[] = []
  let slots = [...input.slots]
  let proposal: WeekPlan = { weekStart: input.current.weekStart, days: input.current.proposal ?? input.current.days }
  let final: WeekPlan = input.current
  for (let k = 1; k <= input.weeks; k++) {
    slots = closeWeek(slots, proposal, final)
    const weekStart = addDays(input.current.weekStart, 7 * k)
    const stored = input.upcoming.find((p) => p.weekStart === weekStart)
    const balanced = input.balance ? balancedProposal(slots, weekStart, stored?.days ?? [], input.balance) : undefined
    proposal = balanced?.plan ?? proposeWeek(slots, weekStart)
    const days = WEEKDAYS.map<PlannedDay>((w) => {
      const fixed = stored?.days.find((d) => d.weekday === w)
      return fixed ? { ...storable(fixed), origin: 'fixed' } : { ...proposal.days.find((d) => d.weekday === w)!, origin: 'forecast', ...(balanced?.moved.includes(w) && { balanced: true as const }) }
    })
    const week: WeekPlan = { ...(stored ?? {}), weekStart, days, stage: 'upcoming' }
    const done = input.edit ? input.edit(week) : week // an edit shifts the weeks after it, in the same pass
    final = done
    out.push(done)
  }
  return out
}

export interface BoardWeek {
  weekStart: string
  /** By date: before, at or after the current week start. */
  stage: WeekStage
  /** What the board shows: computed days for an upcoming week, the stored row otherwise (`days: []` for No record). */
  plan: WeekPlan
  /** The stored row, if any. For an upcoming week it holds the fixed days only. */
  stored?: WeekPlan
  noRecord?: boolean
}

/** Oldest first: the first recorded week ... current + horizon. A week with no row in between is a No record placeholder. */
export function boardWeeks(input: { slots: readonly RotationSlot[]; plans: readonly WeekPlan[]; currentWeekStart: string; horizon: number; balance?: BalanceInput }): BoardWeek[] {
  const { currentWeekStart: cur } = input
  const byStart = new Map(input.plans.map((p) => [p.weekStart, p]))
  const current = byStart.get(cur) && stageOf(byStart.get(cur)!) === 'current'
    ? byStart.get(cur)!
    : { ...(input.balance ? balancedProposal(input.slots, cur, byStart.get(cur)?.days ?? [], input.balance).plan : proposeWeek(input.slots, cur)), stage: 'current' as const, ...(byStart.get(cur) && { days: byStart.get(cur)!.days }) }
  const past = input.plans.filter((p) => p.weekStart < cur).sort((a, b) => a.weekStart.localeCompare(b.weekStart))
  const out: BoardWeek[] = past.map((stored) => ({ weekStart: stored.weekStart, stage: 'past' as const, stored, plan: stored, ...(stored.noRecord && { noRecord: true }) }))
  if (past.length > 0) {
    // every stored row shows, also one off the 7-day grid (written under another week start); a gap week shows only where no stored row overlaps it
    const covered = (w: string) => past.some((r) => r.weekStart <= addDays(w, 6) && addDays(r.weekStart, 6) >= w)
    for (let w = past[0].weekStart; addDays(w, 6) < cur; w = addDays(w, 7)) {
      if (!covered(w)) out.push({ weekStart: w, stage: 'past', noRecord: true, plan: { weekStart: w, days: [], stage: 'past', closed: true, noRecord: true } })
    }
    out.sort((a, b) => a.weekStart.localeCompare(b.weekStart))
  }
  out.push({ weekStart: cur, stage: 'current', plan: current, stored: byStart.get(cur) })
  const upcoming = input.plans.filter((p) => p.weekStart > cur)
  for (const plan of forecastWeeks({ slots: input.slots, current, upcoming, weeks: input.horizon, ...(input.balance && { balance: input.balance }) })) {
    out.push({ weekStart: plan.weekStart, stage: 'upcoming', plan, stored: upcoming.find((p) => p.weekStart === plan.weekStart) })
  }
  return out
}

/** The days to store for an upcoming week after an edit: the stored fixed days plus every day of `next` whose content or status differs from `computed`. Strips `origin`. */
export function fixChanged(computed: WeekPlan, next: WeekPlan, stored?: WeekPlan): PlannedDay[] {
  const out: PlannedDay[] = []
  for (const w of WEEKDAYS) {
    const was = computed.days.find((d) => d.weekday === w)
    const now = next.days.find((d) => d.weekday === w)
    const fixed = stored?.days.find((d) => d.weekday === w)
    if (now && (fixed || !was || !sameDay(was, now))) out.push(storable(now))
    else if (fixed && !now) out.push(storable(fixed))
  }
  return out.sort(byWeekday)
}

/** The upcoming rows that sit on a date that is no week start for the locale are cut anew by date (§3 "Week start change"). Returns the rows to remove and to write. */
export function recutUpcoming(plans: readonly WeekPlan[], locale: string): { remove: string[]; put: WeekPlan[] } {
  const rows = plans.filter((p) => stageOf(p) === 'upcoming')
  const odd = rows.filter((p) => weekStartFor(new Date(`${p.weekStart}T12:00:00`), locale) !== p.weekStart)
  if (odd.length === 0) return { remove: [], put: [] }
  const target = new Map<string, WeekPlan>(rows.filter((p) => !odd.includes(p)).map((p) => [p.weekStart, p]))
  const changed = new Set<string>()
  for (const p of odd) {
    const first = ((new Date(`${p.weekStart}T12:00:00`).getDay() + 6) % 7 + 1) as Weekday // the old row started on this ISO weekday
    for (const d of p.days) {
      const date = addDays(p.weekStart, (d.weekday - first + 7) % 7)
      const ws = weekStartFor(new Date(`${date}T12:00:00`), locale)
      const row = target.get(ws) ?? { weekStart: ws, days: [], stage: 'upcoming' as const }
      if (!row.days.some((x) => x.weekday === d.weekday)) target.set(ws, { ...row, days: [...row.days, d].sort(byWeekday) })
      changed.add(ws)
    }
  }
  return { remove: odd.map((p) => p.weekStart), put: [...changed].map((w) => target.get(w)!) }
}

// ---------- outcomes ----------

export type Outcome = 'cooked' | 'leftovers' | 'other' | 'notCooked' | 'skipped' | 'unconfirmed' | 'planned' | 'free'

/**
 * The one rule for "was it cooked" (§7, changed by the owner on 24 December 2026): ticked, or a planned recipe on a day that is over
 * (see isOver). Derived when read; the stored row stays 'planned'. A leftover day has no recipeId and is never assumed eaten.
 */
export const countsAsCooked = (d: PlannedDay, over: boolean): boolean => d.status === 'cooked' || (d.status === 'planned' && over && !!d.recipeId)

/** A day of this stored plan that is over: before today, in a week that was really current (not No record, not still upcoming). */
export const isOver = (plan: Pick<WeekPlan, 'noRecord' | 'stage'>, date: DateKey, todayKey: DateKey): boolean => !plan.noRecord && plan.stage !== 'upcoming' && date < todayKey

/** The outcome of a day (§1 table). `isPastDay` = the day is before today. A planned leftover before today is Unconfirmed (shown as "Planned"). */
export function outcomeOf(day: PlannedDay, isPastDay: boolean): Outcome {
  if (countsAsCooked(day, isPastDay)) return day.leftoverId ? 'leftovers' : 'cooked'
  if (day.status === 'other') return 'other'
  if (day.status === 'notCooked') return 'notCooked'
  if (day.status === 'skipped') return 'skipped'
  if (!hasContent(day)) return 'free'
  return isPastDay ? 'unconfirmed' : 'planned'
}

export interface WeekSummary { cooked: number; leftovers: number; other: number; notCooked: number; skipped: number; unconfirmed: number; planned: number }

/** Counts per outcome for the one-line summary of a week. Free days are not counted. */
export function weekSummary(plan: WeekPlan, todayKey: DateKey, locale: string): WeekSummary {
  const sum: WeekSummary = { cooked: 0, leftovers: 0, other: 0, notCooked: 0, skipped: 0, unconfirmed: 0, planned: 0 }
  for (const d of plan.days) {
    const o = outcomeOf(d, dateOfDay(plan.weekStart, d.weekday, locale) < todayKey)
    if (o !== 'free') sum[o]++
  }
  return sum
}

/**
 * The weekly question: an ended, recorded week inside the correction window that has a day nobody said anything about (assumed cooked, or a
 * leftover still open). A week where every dinner was ticked or changed by hand has nothing left to ask: each tick asked "Any left over?".
 */
export function needsReview(plan: WeekPlan, todayKey: DateKey): boolean {
  if (stageOf(plan) !== 'past' || plan.noRecord || plan.reviewedOn) return false
  if (!canCorrect(plan.weekStart, todayKey) || addDays(plan.weekStart, 7) > todayKey) return false
  return plan.days.some((d) => d.status === 'planned' && hasContent(d))
}

// ---------- history ----------

export interface HistoryEntry { date: DateKey; kind: 'cooked' | 'alsoCooked' }

/** A day that served `recipeId`: cooked (see countsAsCooked), or an `other` day that cooked it instead. */
function servedOn(d: PlannedDay, recipeId: string, over: boolean): boolean {
  if (d.status === 'other') return d.cookedInstead?.recipeId === recipeId
  return d.recipeId === recipeId && countsAsCooked(d, over)
}

/**
 * When a recipe was cooked, newest first. `cooked` counts the cooked days and the extra batches; `last` is the newest of them.
 * Extra batches = CookedBatch without weekStart; one logged from a plan day is already that day.
 */
export function recipeHistory(plans: readonly WeekPlan[], batches: readonly CookedBatch[], recipeId: string, todayKey: DateKey, locale: string): { cooked: number; last?: DateKey; entries: HistoryEntry[] } {
  const entries: HistoryEntry[] = []
  for (const p of plans) {
    for (const d of p.days) {
      const date = dateOfDay(p.weekStart, d.weekday, locale)
      if (servedOn(d, recipeId, isOver(p, date, todayKey))) entries.push({ date, kind: 'cooked' })
    }
  }
  for (const b of batches) if (b.recipeId === recipeId && !b.weekStart) entries.push({ date: b.cookedOn, kind: 'alsoCooked' })
  entries.sort((a, b) => b.date.localeCompare(a.date))
  return { cooked: entries.length, last: entries[0]?.date, entries }
}

/** Batches cooked outside the plan inside that week, by date. */
export function alsoCookedOn(batches: readonly CookedBatch[], weekStart: string, _locale?: string): CookedBatch[] {
  const end = addDays(weekStart, 6)
  return batches.filter((b) => !b.weekStart && b.cookedOn >= weekStart && b.cookedOn <= end).sort((a, b) => a.cookedOn.localeCompare(b.cookedOn))
}
