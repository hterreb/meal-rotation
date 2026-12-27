// Data access for leftovers (leftovers spec §4-§8). One Dexie transaction per operation.
// A closed leftover (eaten to 0 or thrown away) keeps its row with closedAt; every getter and hook returns open ones only.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { getSettings } from './settings'
import { ensureWeek, loadWeek, putUpcoming } from './week'
import type { CookedBatch, DateKey, Leftover, Place, Recipe, Weekday, WeekPlan } from './types'
import { addDays, firstWeekday, hasContent, isoWeekday, toDateKey, weekStartFor } from '../domain/rotation'
import { fixChanged } from '../domain/weeks'
import { canPlanOn, canStore, guidanceEatBy, isRiceDish, moveLeftover, profileFor, userEatBy } from '../domain/leftovers'

// settings and ingredientLines: loadWeek (editable) may call the balance provider, which reads them (week.ts TABLES).
const TABLES = [db.leftovers, db.weekPlans, db.rotationSlots, db.recipes, db.settings, db.ingredientLines]
const DATE = /^\d{4}-\d{2}-\d{2}$/
const defaultLocale = () => (typeof navigator === 'undefined' ? 'en' : navigator.language)
const isPortions = (n: number) => Number.isInteger(n) && n >= 1 && n <= 20

export const getLeftovers = async (): Promise<Leftover[]> => (await db.leftovers.toArray()).filter((l) => !l.closedAt)

/** Live open leftovers. undefined while loading. */
export function useLeftovers(): Leftover[] | undefined {
  return useLiveQuery(getLeftovers, [])
}

export const getLeftover = (id: string) => db.leftovers.get(id)

/** Live leftover by id, closed ones included. undefined while loading or when missing. */
export function useLeftover(id: string): Leftover | undefined {
  return useLiveQuery(() => db.leftovers.get(id), [id])
}

/** The storage traits of a recipe, as the leftover UI needs them. */
export type RecipeTraits = Pick<Recipe, 'id' | 'title' | 'freezable' | 'keepsAtRoomTemp' | 'roomTempDays' | 'containsCookedRice'>

/** Live traits of all recipes. undefined while loading. */
export function useRecipeTraits(): RecipeTraits[] | undefined {
  return useLiveQuery(async () => (await db.recipes.toArray()).map(({ id, title, freezable, keepsAtRoomTemp, roomTempDays, containsCookedRice }) => ({ id, title, freezable, keepsAtRoomTemp, roomTempDays, containsCookedRice })), [])
}

/** Live week plan, undefined while loading or when none exists. */
export function usePlan(weekStart: string): WeekPlan | undefined {
  return useLiveQuery(() => db.weekPlans.get(weekStart), [weekStart])
}

/** The guidance eat-by date a log would get (no write). Unset in the freezer. Used to warn before Save. */
export async function previewEatBy(recipeId: string | undefined, place: Place, cookedOn: DateKey): Promise<DateKey | undefined> {
  const [settings, recipe] = await Promise.all([getSettings(), recipeId ? db.recipes.get(recipeId) : undefined])
  const lines = recipeId ? await db.ingredientLines.where('recipeId').equals(recipeId).toArray() : []
  return guidanceEatBy(place, cookedOn, { rice: isRiceDish(recipe, lines), recipe, profile: profileFor(settings.fridgeDays) }).eatBy
}

// ---------- log ----------

export interface LogInput {
  recipeId?: string
  title: string
  cookedOn: DateKey
  portionsCooked?: number
  weekStart?: string
  weekday?: Weekday
  /** Splits with 0 portions are dropped. */
  splits: { place: Place; portions: number }[]
}

/** One CookedBatch and one Leftover per split. Throws on bad input. */
export async function logLeftovers(input: LogInput, today: DateKey = toDateKey(new Date())): Promise<Leftover[]> {
  const splits = input.splits.filter((s) => s.portions !== 0)
  if (splits.length === 0) throw new Error('Nothing to log')
  if (splits.some((s) => !isPortions(s.portions))) throw new Error('Each place needs a whole number of portions from 1 to 20')
  if (!input.title.trim()) throw new Error('Title is empty')
  if (!DATE.test(input.cookedOn) || input.cookedOn > today || input.cookedOn < addDays(today, -7)) throw new Error('Cooked date must be within the last 7 days')
  const cooked = input.portionsCooked ?? splits.reduce((n, s) => n + s.portions, 0)
  if (!Number.isInteger(cooked) || cooked < 1 || cooked > 20 * splits.length) throw new Error(`Portions cooked must be a whole number from 1 to ${20 * splits.length}`)

  return db.transaction('rw', [db.settings, db.recipes, db.ingredientLines, db.cookedBatches, db.leftovers], async () => {
    const [settings, recipe] = await Promise.all([getSettings(), input.recipeId ? db.recipes.get(input.recipeId) : undefined])
    const lines = input.recipeId ? await db.ingredientLines.where('recipeId').equals(input.recipeId).toArray() : []
    const profile = profileFor(settings.fridgeDays)
    const rice = isRiceDish(recipe, lines)
    const batch: CookedBatch = {
      id: crypto.randomUUID(), recipeId: input.recipeId, title: input.title.trim(), cookedOn: input.cookedOn,
      portionsCooked: cooked, weekStart: input.weekStart, weekday: input.weekday,
    }
    const out = splits.map<Leftover>((s) => {
      if (!canStore(s.place, recipe)) throw new Error(`This dish cannot go to the ${s.place}`)
      const g = guidanceEatBy(s.place, input.cookedOn, { rice, recipe, profile })
      return {
        id: crypto.randomUUID(), batchId: batch.id, recipeId: input.recipeId, title: batch.title, place: s.place,
        portionsLeft: s.portions, cookedOn: input.cookedOn, storedOn: today, loggedAs: { portions: s.portions, place: s.place },
        frozenOn: s.place === 'freezer' ? today : undefined,
        freezerBestMonths: s.place === 'freezer' ? profile.freezerBestMonths : undefined,
        rice: g.source === 'rice' || undefined,
        eatBy: g.eatBy, guidanceEatBy: g.eatBy,
        eatByOrigin: s.place === 'kitchen' && recipe?.roomTempDays !== undefined ? 'recipe' : 'guidance',
      }
    })
    await db.cookedBatches.add(batch)
    await db.leftovers.bulkAdd(out)
    return out
  })
}

// ---------- change ----------

async function open(id: string): Promise<Leftover> {
  const l = await db.leftovers.get(id)
  if (!l || l.closedAt) throw new Error('Leftover not found')
  return l
}

/** Close a leftover and free the days that still plan it (§8 Changes). A skipped day that still holds it (old data) is freed too. Days already cooked keep it. */
async function close(l: Leftover, by: 'eaten' | 'thrown'): Promise<void> {
  await db.leftovers.put({ ...l, portionsLeft: 0, closedAt: Date.now(), closedBy: by })
  await freeDays(l.id, () => true)
}

/** Free the 'planned' and 'skipped' days that hold this leftover and pass `when`. */
async function freeDays(leftoverId: string, when: (date: DateKey, weekStart: string) => boolean): Promise<void> {
  const locale = defaultLocale()
  for (const p of await db.weekPlans.toArray()) {
    const hit = (d: WeekPlan['days'][number]) => d.leftoverId === leftoverId && d.status !== 'cooked' && when(addDays(p.weekStart, (d.weekday - firstWeekday(locale) + 7) % 7), p.weekStart)
    if (!p.days.some(hit)) continue
    await putFreed(p, hit)
  }
}

/** Free the days of a stored plan that match. An upcoming row drops them (they go back to the forecast, and an empty row goes); any other row keeps a free day. */
async function putFreed(p: WeekPlan, hit: (d: WeekPlan['days'][number]) => boolean): Promise<void> {
  if (p.stage === 'upcoming') await putUpcoming(p.weekStart, p.days.filter((d) => !hit(d)))
  else await db.weekPlans.put({ ...p, days: p.days.map((d) => (hit(d) ? { weekday: d.weekday, status: 'planned' as const } : d)) })
}

export async function setPortions(id: string, portions: number): Promise<void> {
  if (!Number.isInteger(portions) || portions < 0 || portions > 20) throw new Error('Portions must be a whole number from 0 to 20')
  await db.transaction('rw', TABLES, async () => {
    const l = await open(id)
    if (portions === 0) await close(l, 'eaten')
    else await db.leftovers.put({ ...l, portionsLeft: portions })
  })
}

export async function ateOne(id: string): Promise<void> {
  await db.transaction('rw', TABLES, async () => {
    const l = await open(id)
    await setPortionsIn(l, l.portionsLeft - 1)
  })
}

const setPortionsIn = (l: Leftover, n: number) => (n <= 0 ? close(l, 'eaten') : db.leftovers.put({ ...l, portionsLeft: n }).then(() => undefined))

export async function throwAway(id: string): Promise<void> {
  await db.transaction('rw', TABLES, async () => close(await open(id), 'thrown'))
}

/** Undo throwAway, ateOne or clearPast: put the leftovers back as they were (snapshots taken before). Days freed meanwhile stay free. */
export async function restoreLeftovers(...snapshots: Leftover[]): Promise<void> {
  await db.leftovers.bulkPut(snapshots.map((l) => ({ ...l, closedAt: undefined, closedBy: undefined })))
}

/** Clear all past eat-by. Returns what was cleared, for restoreLeftovers. */
export async function clearPast(today: DateKey): Promise<Leftover[]> {
  return db.transaction('rw', TABLES, async () => {
    const past = (await getLeftovers()).filter((l) => l.place !== 'freezer' && l.eatBy !== undefined && l.eatBy < today)
    for (const l of past) await close(l, 'thrown')
    return past
  })
}

/** Move a leftover. Days planned after its new limit (thawing sets eat-by to tomorrow) become free again. */
export async function moveTo(id: string, place: Place, today: DateKey = toDateKey(new Date()), locale = defaultLocale()): Promise<void> {
  await db.transaction('rw', [db.settings, db.recipes, db.ingredientLines, ...TABLES], async () => {
    const l = await open(id)
    const recipe = l.recipeId ? await db.recipes.get(l.recipeId) : undefined
    const lines = l.recipeId ? await db.ingredientLines.where('recipeId').equals(l.recipeId).toArray() : []
    const profile = profileFor((await getSettings()).fridgeDays)
    const moved = moveLeftover(l, place, today, { profile, rice: isRiceDish(recipe, lines), recipe })
    await db.leftovers.put(moved)
    for (const p of await db.weekPlans.toArray()) {
      const late = (d: WeekPlan['days'][number]) => {
        if (d.leftoverId !== l.id || d.status !== 'planned') return false
        const date = addDays(p.weekStart, (d.weekday - firstWeekday(locale) + 7) % 7)
        return date >= today && !canPlanOn(moved, date, today)
      }
      if (p.days.some(late)) await putFreed(p, late)
    }
  })
}

/** The user's own date, earlier or later than the guidance date; never in the past. */
export async function setUserEatBy(id: string, date: DateKey, today: DateKey = toDateKey(new Date())): Promise<void> {
  if (!DATE.test(date)) throw new Error('Bad date')
  if (date < today) throw new Error('The date is in the past')
  await db.transaction('rw', db.leftovers, async () => {
    const l = await open(id)
    if (l.place === 'freezer' || !l.guidanceEatBy) throw new Error('No eat-by date in the freezer')
    const u = userEatBy(l.guidanceEatBy, date)
    await db.leftovers.put({ ...l, eatBy: u.eatBy, eatByOrigin: u.origin })
  })
}

// ---------- plan ----------

const blank = (weekday: Weekday) => ({ weekday, status: 'planned' as const })

async function planOf(weekStart: string): Promise<WeekPlan> {
  const plan = await db.weekPlans.get(weekStart)
  if (!plan) throw new Error('No plan for this week')
  return plan
}

const withDay = (plan: WeekPlan, day: WeekPlan['days'][number]): WeekPlan => ({
  ...plan,
  days: plan.days.some((d) => d.weekday === day.weekday) ? plan.days.map((d) => (d.weekday === day.weekday ? day : d)) : [...plan.days, day].sort((a, b) => a.weekday - b.weekday),
})

/**
 * The plan to edit and how to save it. A current or past week is its stored row. An upcoming week is its computed days (forecast and fixed),
 * saved as the fixed days that changed. Throws when the week has no plan (current week not created yet, a week with no record).
 */
async function editable(weekStart: string, today: DateKey, locale: string): Promise<{ plan: WeekPlan; save: (next: WeekPlan) => Promise<void> }> {
  const stored = await db.weekPlans.get(weekStart)
  if (weekStart <= weekStartFor(new Date(`${today}T00:00:00`), locale)) {
    if (!stored) throw new Error('No plan for this week')
    return { plan: stored, save: (next) => db.weekPlans.put(next).then(() => undefined) }
  }
  const w = await loadWeek(weekStart, new Date(`${today}T12:00:00`), locale)
  return { plan: w.plan, save: (next) => putUpcoming(weekStart, fixChanged(w.plan, next, w.stored)) }
}

/** Put a leftover on a day: leftoverId and portions, no recipeId. Throws when the day is too late or in the past. */
export async function planLeftover(
  weekStart: string, weekday: Weekday, leftoverId: string, portions: number,
  today: DateKey = toDateKey(new Date()), locale = defaultLocale(),
): Promise<void> {
  await db.transaction('rw', TABLES, async () => {
    const l = await open(leftoverId)
    const { plan, save } = await editable(weekStart, today, locale)
    if (!isPortions(portions) || portions > l.portionsLeft) throw new Error('Portions must be a whole number from 1 up to what is left')
    if (!canPlanOn(l, addDays(weekStart, (weekday - firstWeekday(locale) + 7) % 7), today)) throw new Error('Too late for this one')
    const there = plan.days.find((d) => d.weekday === weekday)
    // a forecast day is only pencilled in: a leftover may take it. A fixed day (or a day of the current week) holding something is taken.
    if (hasContent(there) && there?.origin !== 'forecast') throw new Error('This day is taken')
    // only days from today on: an older day that was never ticked does not block
    if ((await db.weekPlans.toArray()).some((p) => p.days.some((d) => d.leftoverId === leftoverId && d.status === 'planned' && addDays(p.weekStart, (d.weekday - firstWeekday(locale) + 7) % 7) >= today))) throw new Error('Already planned on another day')
    await save(withDay(plan, { weekday, leftoverId, portionsPlanned: portions, status: 'planned' }))
  })
}

/** Plan a leftover on a calendar date (this week or later). Creates the current week's plan first when it does not exist yet. */
export async function planLeftoverOnDate(
  leftoverId: string, date: DateKey, portions: number, today: DateKey = toDateKey(new Date()), locale = defaultLocale(),
): Promise<void> {
  const d = new Date(`${date}T00:00:00`)
  const weekStart = weekStartFor(d, locale)
  if (weekStart === weekStartFor(new Date(`${today}T00:00:00`), locale)) await ensureWeek(new Date(), locale)
  await planLeftover(weekStart, isoWeekday(d), leftoverId, portions, today, locale)
}

export async function unplanLeftover(weekStart: string, weekday: Weekday): Promise<void> {
  await db.transaction('rw', db.weekPlans, async () => {
    const plan = await planOf(weekStart)
    if (!plan.days.find((d) => d.weekday === weekday)?.leftoverId) return
    if (plan.stage === 'upcoming') await putFreed(plan, (d) => d.weekday === weekday)
    else await db.weekPlans.put(withDay(plan, blank(weekday)))
  })
}

/**
 * Mark a planned day as eaten or cooked. A leftover day also takes its planned portions off the leftover (closed at 0, clamped to what is left)
 * and stores what it took on the day. A recipe day only changes status; the UI then opens "Any left over?".
 */
export async function markDayDone(weekStart: string, weekday: Weekday): Promise<void> {
  await db.transaction('rw', TABLES, async () => {
    const plan = await planOf(weekStart)
    const day = plan.days.find((d) => d.weekday === weekday)
    // a free day also reads 'planned': closing a leftover can free a later day of the week that is being confirmed
    if (!day || day.status !== 'planned' || !hasContent(day)) return
    const l = day.leftoverId ? await db.leftovers.get(day.leftoverId) : undefined
    const open = l && !l.closedAt ? l : undefined
    const taken = open ? Math.min(day.portionsPlanned ?? open.portionsLeft, open.portionsLeft) : 0
    // Write the day first: closing the leftover then skips this day, because it is no longer 'planned'.
    await db.weekPlans.put(withDay(plan, { ...day, status: 'cooked', ...(day.leftoverId && { portionsTaken: taken }) }))
    if (open) await setPortionsIn(open, open.portionsLeft - taken)
  })
}

/**
 * Undo markDayDone. A leftover day gives back exactly what the tick took, and reopens the leftover only if that tick closed it (not if it was thrown away since).
 * A recipe day removes the "Any left over?" log of this day, but only while none of it was touched; otherwise it returns false and the day stays done.
 */
export async function unmarkDayDone(weekStart: string, weekday: Weekday): Promise<boolean> {
  return db.transaction('rw', [...TABLES, db.cookedBatches], async () => {
    const plan = await planOf(weekStart)
    const day = plan.days.find((d) => d.weekday === weekday)
    if (!day || day.status !== 'cooked') return true
    if (day.leftoverId) {
      const l = await db.leftovers.get(day.leftoverId)
      const taken = day.portionsTaken ?? day.portionsPlanned ?? 0
      if (l && taken > 0 && l.closedBy !== 'thrown') await db.leftovers.put({ ...l, portionsLeft: l.portionsLeft + taken, closedAt: undefined, closedBy: undefined })
    } else {
      const batches = (await db.cookedBatches.toArray()).filter((b) => b.weekStart === weekStart && b.weekday === weekday)
      const ls = (await db.leftovers.toArray()).filter((l) => batches.some((b) => b.id === l.batchId))
      const planned = new Set((await db.weekPlans.toArray()).flatMap((p) => p.days.map((d) => d.leftoverId)))
      const touched = ls.some((l) => !l.loggedAs || l.closedAt || planned.has(l.id) || l.portionsLeft !== l.loggedAs.portions || l.place !== l.loggedAs.place)
      if (touched) return false
      await db.leftovers.bulkDelete(ls.map((l) => l.id))
      await db.cookedBatches.bulkDelete(batches.map((b) => b.id))
    }
    const { portionsTaken: _, ...rest } = day
    await db.weekPlans.put(withDay(plan, { ...rest, status: 'planned' }))
    return true
  })
}

/** Cook a recipe day double or triple (undefined = single). The shopping list scales by it. */
export async function setBatchMultiplier(weekStart: string, weekday: Weekday, multiplier: 2 | 3 | undefined, today: DateKey = toDateKey(new Date()), locale = defaultLocale()): Promise<void> {
  await db.transaction('rw', TABLES, async () => {
    const stored = await db.weekPlans.get(weekStart)
    // a stored day edits in place (current, past, or a fixed day); a forecast day is computed, then fixed
    const { plan, save } = stored?.days.find((d) => d.weekday === weekday)?.recipeId ? { plan: stored, save: (n: WeekPlan) => db.weekPlans.put(n).then(() => undefined) } : await editable(weekStart, today, locale)
    const day = plan.days.find((d) => d.weekday === weekday)
    if (!day?.recipeId) throw new Error('No recipe on this day')
    const { batchMultiplier: _, ...rest } = day
    await save(withDay(plan, multiplier ? { ...rest, batchMultiplier: multiplier } : rest))
  })
}
