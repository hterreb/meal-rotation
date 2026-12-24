// The user's first week, started on a Wednesday (audit N34): nothing lands before today, and the rotation keeps its turn.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { seedStarters, setRecipeOnWeekday } from './recipes'
import { ensureWeek } from './week'
import { STARTERS } from '../domain/starters'
import { boardWeeks, needsReview, recipeHistory } from '../domain/weeks'

const WEDNESDAY = new Date('2026-12-16T10:00:00')
const NEXT_MONDAY = new Date('2026-12-21T10:00:00')
const KEYS = STARTERS.map((s) => s.key)

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(WEDNESDAY)
  vi.stubGlobal('navigator', { language: 'en-GB' })
  await Promise.all(db.tables.map((t) => t.clear()))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const current = () => db.weekPlans.get('2026-12-14').then((p) => p!)
const filled = (days: { weekday: number; recipeId?: string }[]) => days.filter((d) => d.recipeId).map((d) => d.weekday)

describe('the first week', () => {
  it('starters fill today and later only, in the plan and in the proposal', async () => {
    await seedStarters(KEYS, 'en')
    const plan = await ensureWeek(WEDNESDAY, 'en-GB')
    expect(filled(plan.days)).toEqual([3, 4, 5, 6, 7])
    expect(filled(plan.proposal!)).toEqual([3, 4, 5, 6, 7])
  })

  it('a new rotation entry for a day that is over does not fill it', async () => {
    await ensureWeek(WEDNESDAY, 'en-GB')
    await db.recipes.put({ id: 'a', title: 'A', steps: [], sourceType: 'manual', tags: {} })
    await setRecipeOnWeekday('a', 1, true)
    expect(filled((await current()).days)).toEqual([])
  })

  it('the forecast and the next week serve a recipe that had no day first', async () => {
    await seedStarters(KEYS, 'en')
    await db.recipes.put({ id: 'second', title: 'Second', steps: [], sourceType: 'manual', tags: {} })
    await setRecipeOnWeekday('second', 1, true) // Monday: [curry, second]
    const curry = (await db.recipes.toArray()).find((r) => r.title === 'Chickpea and spinach curry')!.id
    const slots = await db.rotationSlots.toArray()
    const next = boardWeeks({ slots, plans: await db.weekPlans.toArray(), currentWeekStart: '2026-12-14', horizon: 1 }).find((w) => w.weekStart === '2026-12-21')!
    expect(next.plan.days.find((d) => d.weekday === 1)?.recipeId).toBe(curry)

    vi.setSystemTime(NEXT_MONDAY)
    const rolled = await ensureWeek(NEXT_MONDAY, 'en-GB')
    expect(rolled.days.find((d) => d.weekday === 1)?.recipeId).toBe(curry)
  })

  it('history and the week review do not name days before the start', async () => {
    await seedStarters(KEYS, 'en')
    vi.setSystemTime(NEXT_MONDAY)
    await ensureWeek(NEXT_MONDAY, 'en-GB')
    const past = await current()
    expect(needsReview(past, '2026-12-21')).toBe(true)
    expect(filled(past.days)).toEqual([3, 4, 5, 6, 7]) // the days the review asks about
    for (const r of await db.recipes.toArray()) {
      for (const e of recipeHistory(await db.weekPlans.toArray(), [], r.id, '2026-12-21', 'en-GB').entries) expect(e.date >= '2026-12-16').toBe(true)
    }
  })
})
