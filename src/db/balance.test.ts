import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { BalanceInput } from '../domain/balance'
import type { Rating } from '../domain/nutrition'
import { forecastWeeks } from '../domain/weeks'
import { db } from './db'
import { ensureWeek, loadWeek, rollWeek, setBalanceProvider } from './week'
import type { Weekday, WeekPlan } from './types'

const L = 'de-DE'
const NOW = new Date(2026, 11, 17, 10) // Thursday of week W0
const W0 = '2026-12-14'
const W1 = '2026-12-21'
const rating = (score: number): Rating => ({
  levels: { energy: 'low', fat: 'low', saturates: 'low', sugars: 'low', salt: 'low' }, plus: { fibre: false, vegetables: false }, score, label: score >= 8 ? 'light' : score <= 4 ? 'rich' : 'medium',
})
const SCORES: Record<string, number> = { lasagne: 3, pie: 3, curry: 9, pizza: 3, risotto: 4 }
const B: BalanceInput = { recipeIdOf: (d) => d.recipeId, ratingOf: (id) => (id in SCORES ? rating(SCORES[id]) : undefined), factsOf: () => undefined, recipeOf: () => undefined, checksOff: [] }
const slot = (id: string, weekday: Weekday, recipeIds: string[]) => ({ id, weekday, recipeIds, nextIndex: 0 })
const mon = (p: WeekPlan) => p.days.find((d) => d.weekday === 1)!

beforeEach(async () => {
  setBalanceProvider(undefined)
  await Promise.all([db.recipes, db.weekPlans, db.rotationSlots, db.settings].map((t) => t.clear()))
  await db.rotationSlots.bulkPut([slot('s1', 1, ['lasagne', 'pie', 'curry']), slot('s2', 2, ['pizza']), slot('s3', 3, ['risotto'])])
})

describe('balanced order: a forecast week that becomes current holds the same days', () => {
  it('rollWeek with the same balance builds the week the forecast showed, and the pointers stay right', async () => {
    const slots = await db.rotationSlots.toArray()
    const cur = await ensureWeek(NOW, L) // current week, proposal lasagne on Monday
    expect(mon(cur).recipeId).toBe('lasagne')
    const forecast = forecastWeeks({ slots, current: cur, upcoming: [], weeks: 3, balance: B })
    const rolled = rollWeek(slots, [cur], W1, { balance: B })
    expect(rolled.plan.days.map((d) => d.recipeId)).toEqual(forecast[0].days.map((d) => d.recipeId))
    expect(mon(rolled.plan).recipeId).toBe('curry')
    expect(mon(rolled.plan).balanced).toBeUndefined() // computed-only, never stored
    // the week after, forecast from the new current week = what the first forecast showed for it
    const again = forecastWeeks({ slots: rolled.slots, current: rolled.plan, upcoming: [], weeks: 2, balance: B })
    expect(mon(again[0]).recipeId).toBe(mon(forecast[1]).recipeId)
    expect(mon(again[1]).recipeId).toBe(mon(forecast[2]).recipeId)
  })
  it('a week that was current and holds fixed days: rollWeek keeps them and the same search', () => {
    const slots = [slot('s1', 1, ['lasagne', 'pie', 'curry']), slot('s2', 2, ['pizza']), slot('s3', 3, ['risotto'])]
    const cur: WeekPlan = { weekStart: W0, stage: 'current', days: [], proposal: [{ weekday: 1, recipeId: 'lasagne', status: 'planned' }] }
    const fixed: WeekPlan = { weekStart: W1, stage: 'upcoming', days: [{ weekday: 3, recipeId: 'x', status: 'planned' }] }
    const forecast = forecastWeeks({ slots, current: { ...cur, days: cur.proposal! }, upcoming: [fixed], weeks: 1, balance: B })[0]
    const rolled = rollWeek(slots, [{ ...cur, days: cur.proposal! }], W1, { upcoming: fixed, balance: B })
    expect(rolled.plan.days.map((d) => d.recipeId)).toEqual(forecast.days.map((d) => d.recipeId))
  })
  it('ensureWeek asks the registered provider when a week rolls and loadWeek shows the same days', async () => {
    await ensureWeek(NOW, L) // the current week exists already: balance never changes it
    setBalanceProvider(async () => B)
    const shown = await loadWeek(W1, NOW, L) // forecast
    expect(mon(shown.plan)).toMatchObject({ recipeId: 'curry', balanced: true })
    const next = await ensureWeek(new Date(2026, 11, 22), L) // W1 becomes current
    expect(next.weekStart).toBe(W1)
    expect(mon(next).recipeId).toBe('curry')
    expect(next.proposal!.find((d) => d.weekday === 1)!.recipeId).toBe('curry')
    // pointers: curry was served out of turn only once the week closes; lasagne is still next
    const slots = await db.rotationSlots.get('s1')
    expect(slots!.recipeIds[slots!.nextIndex]).toBe('pie') // lasagne was served in W0 (planned counts as served)
  })
  it('without a provider nothing changes: list order', async () => {
    await ensureWeek(NOW, L)
    const next = await ensureWeek(new Date(2026, 11, 22), L)
    expect(mon(next).recipeId).toBe('pie')
  })
})
