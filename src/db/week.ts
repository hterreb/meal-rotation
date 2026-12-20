// Data access for the Week tab: the weeks (current, upcoming, past), rollover, rotation persistence.
// Stored rows: current = whole week with proposal; upcoming = fixed days only (forecast days are computed, domain/weeks.ts); past = closed.
import { db } from './db'
import { canPlanOn } from '../domain/leftovers'
import { balancedProposal, type BalanceInput } from '../domain/balance'
import { markDayDone, unmarkDayDone } from './leftovers'
import type { CookedBatch, DateKey, PlannedDay, RotationSlot, Weekday, WeekPlan } from './types'
import {
  addDays, isFreeDay, toDateKey, closeWeek, isoWeekday, firstWeekday, hasContent, markServedAgain, proposeWeek, requeueFront, servedRecipes, skipDay, swapDays, weekStartFor,
} from '../domain/rotation'
import {
  boardWeeks, canCorrect, dateOfDay, fixChanged, forecastWeeks, HORIZON_WEEKS, recutUpcoming, stageOf, storable, weeksBetween, type BoardWeek,
} from '../domain/weeks'

const defaultLocale = () => (typeof navigator === 'undefined' ? 'en' : navigator.language)
const byWeekday = (a: PlannedDay, b: PlannedDay) => a.weekday - b.weekday
const blank = (weekday: Weekday): PlannedDay => ({ weekday, status: 'planned' })
const dayOf = (plan: WeekPlan, weekday: Weekday): PlannedDay => plan.days.find((d) => d.weekday === weekday) ?? blank(weekday)
const withDay = (plan: WeekPlan, day: PlannedDay): WeekPlan => ({ ...plan, days: [...plan.days.filter((d) => d.weekday !== day.weekday), day].sort(byWeekday) })

/**
 * Pure rollover: close every stored week that is over and not yet past, in order, then build the new current week.
 * A week that was never current (stage upcoming) becomes No record and does not advance the rotation. A week that was current
 * closes through closeWeek. Planned days stay planned (Unconfirmed) (they still count as served for the rotation). `opts.upcoming` = the stored fixed days of the new week.
 */
export function rollWeek(
  slots: readonly RotationSlot[],
  pastPlans: readonly WeekPlan[],
  weekStart: string,
  opts: { upcoming?: WeekPlan; titleOf?: (recipeId: string) => string | undefined; balance?: BalanceInput } = {},
): { slots: RotationSlot[]; closed: string[]; closedPlans: WeekPlan[]; plan: WeekPlan } {
  let next = [...slots]
  const closed: string[] = []
  const closedPlans: WeekPlan[] = []
  const open = pastPlans.filter((p) => stageOf(p) !== 'past' && !p.closed && p.weekStart < weekStart).sort((a, b) => a.weekStart.localeCompare(b.weekStart))
  for (const p of open) {
    closed.push(p.weekStart)
    if (stageOf(p) === 'upcoming') {
      closedPlans.push({ ...p, stage: 'past', closed: true, noRecord: true })
      continue
    }
    next = closeWeek(next, { weekStart: p.weekStart, days: p.proposal ?? p.days }, p)
    const titled = p.days.map((d) => {
      const title = d.recipeId && !d.titleAtTheTime ? opts.titleOf?.(d.recipeId) : undefined
      return title ? { ...d, titleAtTheTime: title } : d
    })
    closedPlans.push({ ...p, stage: 'past', closed: true, days: titled })
  }
  // With balance the new week holds the days the forecast showed for it (same slots, same fixed days, same search).
  const proposed = opts.balance ? balancedProposal(next, weekStart, opts.upcoming?.days ?? [], opts.balance).plan : proposeWeek(next, weekStart)
  const days = proposed.days.map((d) => opts.upcoming?.days.find((u) => u.weekday === d.weekday) ?? d)
  return { slots: next, closed, closedPlans, plan: { ...opts.upcoming, weekStart, days, proposal: proposed.days, stage: 'current' } }
}

/** Every cooked day of the stored plans with its date: cooked, or an `other` day that cooked a library recipe. A planned day (Unconfirmed) does not count. */
function* servedDays(plans: readonly WeekPlan[], locale: string): Generator<{ recipeId: string; date: DateKey; weekday: Weekday }> {
  for (const p of plans) {
    for (const d of p.days) {
      const recipeId = d.status === 'other' ? d.cookedInstead?.recipeId : d.status === 'cooked' ? d.recipeId : undefined
      if (!recipeId) continue // a leftover day has no recipeId, so it never counts
      const date = dateOfDay(p.weekStart, d.weekday, locale)
      yield { recipeId, date, weekday: d.weekday }
    }
  }
}

const noon = (key: DateKey) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime() }

/**
 * Epoch ms of the last time each recipe was cooked (weeks spec §5 "served"): cooked days, `other` days that cooked it, and batches cooked outside the plan. Skipped and not cooked days do not count.
 */
export function lastCookedFrom(plans: readonly WeekPlan[], _now: Date, locale: string, batches: readonly CookedBatch[] = []): Record<string, number> {
  const out: Record<string, number> = {}
  const see = (id: string, date: DateKey) => { const at = noon(date); if (at > (out[id] ?? -Infinity)) out[id] = at }
  for (const s of servedDays(plans, locale)) see(s.recipeId, s.date)
  for (const b of batches) if (b.recipeId && !b.weekStart) see(b.recipeId, b.cookedOn)
  return out
}

/** How often each recipe was served on each weekday, for the habit factor: key `${recipeId}:${weekday}`. */
export function cookedByWeekday(plans: readonly WeekPlan[], _now: Date, locale: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const s of servedDays(plans, locale)) out[`${s.recipeId}:${s.weekday}`] = (out[`${s.recipeId}:${s.weekday}`] ?? 0) + 1
  return out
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

/**
 * Set what happened on a day of a past week (inside the correction window) or of the current week (up to today); throws otherwise.
 * A past week then fixes the rotation: a recipe no longer served goes back to the front of its weekday's queue (requeueFront), one served
 * again skips that turn (markServedAgain). A leftover day goes through markDayDone / unmarkDayDone, so its portions stay right.
 */
export async function setDayOutcome(weekStart: string, weekday: Weekday, to: DayOutcomeChoice, now = new Date(), locale = defaultLocale()): Promise<OutcomeSnapshot> {
  return db.transaction('rw', [...TABLES(), db.leftovers, db.cookedBatches], async () => {
    const { cur, today } = await readState(now, locale)
    const plan = await db.weekPlans.get(weekStart)
    const isPast = weekStart < cur
    if (!plan || weekStart > cur) throw new Error('No outcome for this week yet')
    if (isPast && !canCorrect(weekStart, today)) throw new Error('This week is too old to correct')
    if (!isPast && dateOfDay(weekStart, weekday, locale) > today) throw new Error('This day is still ahead')
    const day = plan.days.find((d) => d.weekday === weekday)
    if (!day || !hasContent(day)) throw new Error('Nothing planned on this day')
    const status = typeof to === 'string' ? to : 'other'
    if (day.leftoverId) {
      if (day.status === 'cooked' && status !== 'cooked') await unmarkDayDone(weekStart, weekday)
      else if (status === 'cooked' && day.status !== 'cooked') {
        if (day.status !== 'planned') await db.weekPlans.put(withDay(plan, { ...day, status: 'planned' }))
        await markDayDone(weekStart, weekday)
      }
    }
    const fresh = (await db.weekPlans.get(weekStart))!
    const { cookedInstead: _, ...base } = dayOf(fresh, weekday)
    const after: PlannedDay = { ...base, status, ...(typeof to === 'object' && { cookedInstead: to.other }) }
    const next = withDay(fresh, after)
    const snapshot: OutcomeSnapshot = { slots: await db.rotationSlots.toArray(), reviewedOn: plan.reviewedOn }
    // the review is done only when no unconfirmed day is left
    const open = next.days.some((d) => d.status === 'planned' && hasContent(d) && dateOfDay(weekStart, d.weekday, locale) < today)
    await db.weekPlans.put({ ...next, ...(isPast && !open && { reviewedOn: today }) })
    if (!isPast) return snapshot
    let slots = snapshot.slots
    const was = servedRecipes(plan)
    const now2 = servedRecipes(next)
    for (const id of new Set([day.recipeId, day.cookedInstead?.recipeId, after.cookedInstead?.recipeId])) {
      if (!id) continue
      if (was.has(id) && !now2.has(id)) slots = requeueFront(slots, weekday, id)
      else if (!was.has(id) && now2.has(id)) slots = markServedAgain(slots, weekday, id)
    }
    await db.rotationSlots.clear()
    await db.rotationSlots.bulkPut(slots.filter((s) => s.recipeIds.length > 0))
    return snapshot
  })
}

/** What setDayOutcome changed besides the day: the slots and the week's reviewedOn as they were. */
export interface OutcomeSnapshot { slots: RotationSlot[]; reviewedOn?: DateKey }

/** Undo setDayOutcome exactly: put the day back to its previous choice (leftover portions go through markDayDone / unmarkDayDone), then restore the saved slots and reviewedOn. */
export async function undoDayOutcome(weekStart: string, weekday: Weekday, previous: DayOutcomeChoice, snapshot: OutcomeSnapshot, now = new Date(), locale = defaultLocale()): Promise<void> {
  await db.transaction('rw', [...TABLES(), db.leftovers, db.cookedBatches], async () => {
    await setDayOutcome(weekStart, weekday, previous, now, locale)
    await db.rotationSlots.clear()
    await db.rotationSlots.bulkPut(snapshot.slots.filter((s) => s.recipeIds.length > 0))
    const plan = await db.weekPlans.get(weekStart)
    if (plan) {
      const { reviewedOn: _, ...rest } = plan
      await db.weekPlans.put({ ...rest, ...(snapshot.reviewedOn && { reviewedOn: snapshot.reviewedOn }) })
    }
  })
}

export async function savePlan(plan: WeekPlan): Promise<void> {
  await db.weekPlans.put(plan)
}

/** Save a changed plan and/or changed slots in one transaction (undefined = unchanged). */
export async function savePlanAndSlots(plan: WeekPlan | undefined, slots: readonly RotationSlot[] | undefined): Promise<void> {
  await db.transaction('rw', db.rotationSlots, db.weekPlans, async () => {
    if (plan) await savePlan(plan)
    if (slots) await saveSlots(slots)
  })
}

/** Where the nutrition context for balanced order comes from (nutrition spec §8). Undefined = balanced order off. Set once by the app; read only when a week rolls over or the board is computed. */
type BalanceProvider = () => Promise<BalanceInput | undefined>
let balanceProvider: BalanceProvider | undefined
export function setBalanceProvider(provider: BalanceProvider | undefined): void {
  balanceProvider = provider
}

/**
 * Get or create the plan for the week that contains `now`. Rolls every week that is over into the past on first call (see rollWeek).
 * `balance`: the nutrition context for balanced order; without it the registered provider is asked, and only when a week really rolls.
 */
export async function ensureWeek(now: Date, locale: string, balance?: BalanceInput): Promise<WeekPlan> {
  const weekStart = weekStartFor(now, locale)
  if (!balance && balanceProvider) {
    // The provider reads other tables, so it runs before the transaction below; ask it only when this call will roll a week.
    const rows = await db.weekPlans.toArray()
    const current = rows.find((p) => p.weekStart === weekStart)
    const rolls = !(current && stageOf(current) === 'current') || rows.some((p) => p.weekStart < weekStart && stageOf(p) !== 'past' && !p.closed)
    if (rolls) balance = await balanceProvider()
  }
  return db.transaction('rw', db.weekPlans, db.rotationSlots, db.recipes, async () => {
    let plans = await db.weekPlans.toArray()
    // a current row that starts after the new current week start (week start changed) is upcoming now: its days become fixed days
    const demoted = plans.filter((p) => stageOf(p) === 'current' && p.weekStart > weekStart).map(({ proposal: _, ...p }) => ({ ...p, stage: 'upcoming' as const }))
    if (demoted.length > 0) {
      await db.weekPlans.bulkPut(demoted)
      plans = await db.weekPlans.toArray()
    }
    const recut = recutUpcoming(plans, locale)
    if (recut.remove.length > 0) {
      await db.weekPlans.bulkDelete(recut.remove)
      await db.weekPlans.bulkPut(recut.put)
      plans = await db.weekPlans.toArray()
    }
    const existing = plans.find((p) => p.weekStart === weekStart)
    const stale = plans.filter((p) => p.weekStart < weekStart && stageOf(p) !== 'past' && !p.closed)
    if (existing && stageOf(existing) === 'current' && stale.length === 0) return existing
    const slots = await db.rotationSlots.toArray()
    const titles = new Map<string, string>()
    const ids = [...new Set(stale.flatMap((p) => p.days.map((d) => d.recipeId).filter((id): id is string => !!id)))]
    for (const r of await db.recipes.bulkGet(ids)) if (r) titles.set(r.id, r.title)
    const rolled = rollWeek(slots, stale, weekStart, { upcoming: existing && stageOf(existing) === 'upcoming' ? existing : undefined, titleOf: (id) => titles.get(id), balance })
    if (rolled.closed.length > 0) {
      await db.rotationSlots.clear()
      await db.rotationSlots.bulkPut(rolled.slots.filter((s) => s.recipeIds.length > 0))
      await db.weekPlans.bulkPut(rolled.closedPlans)
    }
    if (existing && stageOf(existing) === 'current') return existing
    await db.weekPlans.put(rolled.plan)
    return rolled.plan
  })
}

// ---------- the board: any week, computed ----------

// settings, ingredientLines and leftovers: the balance provider reads them from inside these transactions (a second transaction on the same tables would wait for this one).
const TABLES = () => [db.weekPlans, db.rotationSlots, db.recipes, db.settings, db.ingredientLines, db.leftovers] as const

async function readState(now: Date, locale: string) {
  const balance = await balanceProvider?.()
  const current = await ensureWeek(now, locale, balance)
  const [slots, plans] = await Promise.all([db.rotationSlots.toArray(), db.weekPlans.toArray()])
  return { slots, plans, current, cur: current.weekStart, today: toDateKey(now), balance }
}
type State = Awaited<ReturnType<typeof readState>>

function weekIn(st: State, weekStart: string): BoardWeek {
  const horizon = Math.max(HORIZON_WEEKS, weeksBetween(st.cur, weekStart))
  const found = boardWeeks({ slots: st.slots, plans: st.plans, currentWeekStart: st.cur, horizon, balance: st.balance }).find((w) => w.weekStart === weekStart)
  return found ?? { weekStart, stage: 'past', noRecord: true, plan: { weekStart, days: [], stage: 'past', closed: true, noRecord: true } }
}

/** Write an edited board week: the current week whole, an upcoming week as its fixed days. */
async function commit(w: BoardWeek, next: WeekPlan): Promise<void> {
  if (w.stage === 'upcoming') await putUpcoming(w.weekStart, fixChanged(w.plan, next, w.stored))
  else await db.weekPlans.put({ ...next, days: next.days.map(storable) })
}

/** Any week as the board shows it. An upcoming week has computed days (forecast and fixed); `stored` holds the fixed ones. */
export async function loadWeek(weekStart: string, now = new Date(), locale = defaultLocale()): Promise<BoardWeek> {
  return db.transaction('rw', TABLES(), async () => weekIn(await readState(now, locale), weekStart))
}

/** Store the fixed days of an upcoming week. An empty list deletes the row. A current or past row is never touched. */
export async function putUpcoming(weekStart: string, days: readonly PlannedDay[]): Promise<void> {
  await db.transaction('rw', db.weekPlans, async () => {
    const ex = await db.weekPlans.get(weekStart)
    if (ex && stageOf(ex) !== 'upcoming') return
    if (days.length === 0) {
      if (ex) await db.weekPlans.delete(weekStart)
      return
    }
    await db.weekPlans.put({ ...ex, weekStart, days: days.map(storable).sort(byWeekday), stage: 'upcoming' })
  })
}

/** Fix all seven days of an upcoming week as they stand. No-op for any other week. */
export async function fixWeek(weekStart: string, now = new Date(), locale = defaultLocale()): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    const w = weekIn(await readState(now, locale), weekStart)
    if (w.stage === 'upcoming') await putUpcoming(weekStart, w.plan.days)
  })
}

/** Release every fixed day of an upcoming week: it returns to the forecast. */
export async function releaseWeek(weekStart: string, now = new Date(), locale = defaultLocale()): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    if (weekIn(await readState(now, locale), weekStart).stage === 'upcoming') await putUpcoming(weekStart, [])
  })
}

/** Fix one forecast day exactly as it stands (upcoming weeks only). */
export async function fixDay(weekStart: string, weekday: Weekday, now = new Date(), locale = defaultLocale()): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    const w = weekIn(await readState(now, locale), weekStart)
    if (w.stage === 'upcoming') await putUpcoming(weekStart, [...(w.stored?.days ?? []).filter((d) => d.weekday !== weekday), dayOf(w.plan, weekday)])
  })
}

/** Release one fixed day: it returns to the forecast (upcoming weeks only). */
export async function releaseDay(weekStart: string, weekday: Weekday, now = new Date(), locale = defaultLocale()): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    const w = weekIn(await readState(now, locale), weekStart)
    if (w.stage === 'upcoming' && w.stored) await putUpcoming(weekStart, w.stored.days.filter((d) => d.weekday !== weekday))
  })
}

/**
 * Mark a range of dates (inclusive) as away. The current week: today on, through skipDay. An upcoming week: fixed skipped days that keep the
 * forecast recipe. Past dates and dates beyond the horizon are ignored. Returns how many days were skipped.
 */
export async function markAway(from: DateKey, to: DateKey, now = new Date(), locale = defaultLocale()): Promise<number> {
  return db.transaction('rw', TABLES(), async () => {
    const st0 = await readState(now, locale)
    // ponytail: a plain bound keeps a typo like year 9999 from looping for ever
    if (to > addDays(st0.today, 3650)) throw new Error('Away ranges end within 10 years')
    const byWeek = new Map<string, Weekday[]>()
    for (let date = from < st0.today ? st0.today : from; date <= to; date = addDays(date, 1)) {
      const ws = weekStartFor(new Date(`${date}T12:00:00`), locale)
      byWeek.set(ws, [...(byWeek.get(ws) ?? []), isoWeekday(new Date(`${date}T12:00:00`))])
    }
    let count = 0
    const skipIn = (plan: WeekPlan, days: readonly Weekday[]): WeekPlan => {
      let next = plan
      for (const wd of days) {
        if (dayOf(next, wd).status === 'skipped') continue
        const skipped = skipDay(next, wd)
        if (skipped !== next) count++
        next = skipped
      }
      return next
    }
    const curDays = byWeek.get(st0.cur)
    if (curDays) {
      const next = skipIn(st0.current, curDays)
      if (next !== st0.current) await db.weekPlans.put(next)
    }
    const lastWs = [...byWeek.keys()].sort().at(-1)
    if (!lastWs || lastWs <= st0.cur) return count
    const st = await readState(now, locale) // the current week's change shifts the forecast
    const computed = new Map<string, WeekPlan>()
    const edited = forecastWeeks({
      slots: st.slots, current: st.current, upcoming: st.plans.filter((p) => p.weekStart > st.cur), weeks: weeksBetween(st.cur, lastWs), balance: st.balance,
      edit: (week) => { computed.set(week.weekStart, week); const days = byWeek.get(week.weekStart); return days ? skipIn(week, days) : week },
    })
    for (const w of edited) {
      const was = computed.get(w.weekStart)!
      if (w !== was) await putUpcoming(w.weekStart, fixChanged(was, w, st.plans.find((p) => p.weekStart === w.weekStart)))
    }
    return count
  })
}

/**
 * Swap two days, also across weeks (a free day simply takes the card). Past weeks and cooked days refuse (throws). A leftover must still be
 * plannable on its new date. Both weeks are computed before either is written; an upcoming week stores the days that changed as fixed.
 */
export async function moveDayToWeek(
  from: { weekStart: string; weekday: Weekday }, to: { weekStart: string; weekday: Weekday }, now = new Date(), locale = defaultLocale(),
): Promise<void> {
  await db.transaction('rw', [...TABLES(), db.leftovers], async () => {
    const st = await readState(now, locale)
    const fw = weekIn(st, from.weekStart)
    const tw = weekIn(st, to.weekStart)
    if (fw.stage === 'past' || tw.stage === 'past') throw new Error('Past plans are read-only')
    if (from.weekStart === to.weekStart && from.weekday === to.weekday) return
    const fd = dayOf(fw.plan, from.weekday)
    const td = dayOf(tw.plan, to.weekday)
    if (fd.status === 'cooked' || td.status === 'cooked') throw new Error('A cooked day stays where it is')
    for (const [d, week, weekday] of [[fd, to.weekStart, to.weekday], [td, from.weekStart, from.weekday]] as const) {
      const l = d.leftoverId ? await db.leftovers.get(d.leftoverId) : undefined
      if (l && !canPlanOn(l, dateOfDay(week, weekday, locale), st.today)) throw new Error('Too late for this one')
    }
    if (from.weekStart === to.weekStart) {
      await commit(fw, swapDays(fw.plan, from.weekday, to.weekday))
      return
    }
    await commit(fw, withDay(fw.plan, { ...storable(td), weekday: from.weekday }))
    await commit(tw, withDay(tw.plan, { ...storable(fd), weekday: to.weekday }))
  })
}

/** Use a week again: its recipes that still exist land as fixed days on an upcoming week. Leftovers, skipped days and deleted recipes are left out. */
export async function copyWeek(fromWeekStart: string, toWeekStart: string, now = new Date(), locale = defaultLocale()): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    const st = await readState(now, locale)
    const src = weekIn(st, fromWeekStart)
    const dst = weekIn(st, toWeekStart)
    if (dst.stage !== 'upcoming') throw new Error('Copy goes to an upcoming week')
    const picked = src.plan.days.filter((d) => d.recipeId && !d.leftoverId && d.status !== 'skipped')
    const exists = (await db.recipes.bulkGet(picked.map((d) => d.recipeId!))).map((r) => !!r)
    const copied = picked.filter((_, i) => exists[i]).map<PlannedDay>((d) => ({ weekday: d.weekday, recipeId: d.recipeId, status: 'planned' }))
    await putUpcoming(toWeekStart, [...(dst.stored?.days ?? []).filter((d) => !copied.some((c) => c.weekday === d.weekday)), ...copied])
  })
}

export type DayOutcomeChoice = 'cooked' | 'notCooked' | 'planned' | { other: { recipeId?: string; title: string } }

/** The week review "Yes": every unconfirmed recipe day becomes cooked, leftover days are marked eaten (portions come off). Sets reviewedOn. */
export async function confirmWeek(weekStart: string, now = new Date()): Promise<void> {
  await db.transaction('rw', [db.weekPlans, db.leftovers, db.cookedBatches, db.rotationSlots, db.recipes, db.settings, db.ingredientLines], async () => {
    const plan = await db.weekPlans.get(weekStart)
    if (!plan) return
    for (const d of plan.days) if (d.leftoverId && d.status === 'planned') await markDayDone(weekStart, d.weekday)
    const fresh = (await db.weekPlans.get(weekStart))!
    // the rotation is unchanged: an unticked day was already served when the week closed
    await db.weekPlans.put({ ...fresh, reviewedOn: toDateKey(now), days: fresh.days.map((d) => (d.recipeId && d.status === 'planned' ? { ...d, status: 'cooked' as const } : d)) })
  })
}

/** Delete the past weeks, and the cooked batches before the current week that no open leftover uses (with their closed leftovers). */
export async function clearHistory(now = new Date(), locale = defaultLocale()): Promise<void> {
  await db.transaction('rw', [...TABLES(), db.cookedBatches, db.leftovers], async () => {
    const { cur, plans } = await readState(now, locale)
    await db.weekPlans.bulkDelete(plans.filter((p) => p.weekStart < cur && stageOf(p) === 'past').map((p) => p.weekStart))
    const leftovers = await db.leftovers.toArray()
    const planned = new Set(plans.filter((p) => p.weekStart >= cur).flatMap((p) => p.days.map((d) => d.leftoverId)))
    // a leftover that a current or upcoming day still holds (even closed: ticked eaten) keeps its batch
    const used = new Set(leftovers.filter((l) => !l.closedAt || planned.has(l.id)).map((l) => l.batchId))
    const gone = (await db.cookedBatches.toArray()).filter((b) => b.cookedOn < cur && !used.has(b.id)).map((b) => b.id)
    await db.leftovers.bulkDelete(leftovers.filter((l) => gone.includes(l.batchId)).map((l) => l.id))
    await db.cookedBatches.bulkDelete(gone)
  })
}

/**
 * Pure: a recipe was added to a weekday's rotation. When this week's day is still free (no recipe, not skipped)
 * and is today or later, put the recipe there and record it in the proposal, so closeWeek advances the pointer.
 * A day the user already filled or skipped is never touched.
 */
export function placeNewRotationEntry(plan: WeekPlan, weekday: Weekday, recipeId: string, todayKey: string, locale: string): WeekPlan {
  const day = plan.days.find((d) => d.weekday === weekday)
  if (!isFreeDay(day)) return plan
  if (addDays(plan.weekStart, (weekday - firstWeekday(locale) + 7) % 7) < todayKey) return plan
  const put = (days: WeekPlan['days']) => {
    const entry = { weekday, recipeId, status: 'planned' as const }
    return days.some((d) => d.weekday === weekday) ? days.map((d) => (d.weekday === weekday ? entry : d)) : [...days, entry].sort((a, b) => a.weekday - b.weekday)
  }
  return { ...plan, days: put(plan.days), proposal: put(plan.proposal ?? []) }
}

/** Apply placeNewRotationEntry to the stored plan of the week that holds `now`. No plan yet: nothing to do. */
export async function placeInCurrentWeek(recipeId: string, weekday: Weekday, now = new Date(), locale = typeof navigator === 'undefined' ? 'en' : navigator.language): Promise<void> {
  // Joins an outer transaction (setRecipeOnWeekday) when there is one.
  await db.transaction('rw', db.weekPlans, async () => {
    const plan = await db.weekPlans.get(weekStartFor(now, locale))
    if (!plan) return
    const next = placeNewRotationEntry(plan, weekday, recipeId, toDateKey(now), locale)
    if (next !== plan) await db.weekPlans.put(next)
  })
}
