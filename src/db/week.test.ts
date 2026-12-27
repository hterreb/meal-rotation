import { describe, expect, it } from 'vitest'
import type { RotationSlot, WeekPlan } from './types'
import { isPlanningTime, lastCookedFrom, placeNewRotationEntry, rollWeek } from './week'

const slots: RotationSlot[] = [{ id: 's1', weekday: 1, recipeIds: ['a', 'b', 'c'], nextIndex: 0 }]
const week1: WeekPlan = {
  weekStart: '2026-12-07',
  days: [{ weekday: 1, recipeId: 'a', status: 'cooked' }],
  proposal: [{ weekday: 1, recipeId: 'a', status: 'planned' }],
}

describe('week rollover', () => {
  it('closes the previous week and proposes the next recipe', () => {
    const r = rollWeek(slots, [week1], '2026-12-14')
    expect(r.closed).toEqual(['2026-12-07'])
    expect(r.plan.days[0].recipeId).toBe('b')
    expect(r.plan.proposal).toEqual(r.plan.days)
  })
  it('keeps the recipe next in line when its day was skipped', () => {
    const skipped = { ...week1, days: [{ weekday: 1 as const, recipeId: 'a', status: 'skipped' as const }] }
    expect(rollWeek(slots, [skipped], '2026-12-14').plan.days[0].recipeId).toBe('a')
  })
  it('does not close a week twice, and closes several missed weeks in order', () => {
    expect(rollWeek(slots, [{ ...week1, closed: true }], '2026-12-14').plan.days[0].recipeId).toBe('a')
    const week2: WeekPlan = { weekStart: '2026-12-14', days: [{ weekday: 1, recipeId: 'b', status: 'cooked' }], proposal: [{ weekday: 1, recipeId: 'b', status: 'planned' }] }
    expect(rollWeek(slots, [week2, week1], '2026-12-21').plan.days[0].recipeId).toBe('c')
  })
  it('shows next week from the planning day on (Saturday, Monday start)', () => {
    const wk = '2026-12-14'
    expect(isPlanningTime(new Date(2026, 11, 18), wk, 6, 'de-DE')).toBe(false) // Friday
    expect(isPlanningTime(new Date(2026, 11, 19), wk, 6, 'de-DE')).toBe(true) // Saturday
    expect(isPlanningTime(new Date(2026, 11, 20), wk, 6, 'de-DE')).toBe(true)
  })
})

describe('time since cooked', () => {
  it('keeps planned days planned (Unconfirmed), fills the title, and marks a never-current week as No record', () => {
    const wk: WeekPlan = { ...week1, days: [{ weekday: 1, recipeId: 'a', status: 'planned' }, { weekday: 2, recipeId: 'b', status: 'skipped' }, { weekday: 3, status: 'planned' }] }
    const r = rollWeek(slots, [wk], '2026-12-14', { titleOf: (id) => `T-${id}` })
    expect(r.closedPlans[0]).toMatchObject({ closed: true, stage: 'past' })
    expect(r.closedPlans[0].days.map((d) => d.status)).toEqual(['planned', 'skipped', 'planned'])
    expect(r.closedPlans[0].days.map((d) => d.titleAtTheTime)).toEqual(['T-a', 'T-b', undefined])
    const never: WeekPlan = { weekStart: '2026-12-07', stage: 'upcoming', days: [{ weekday: 1, recipeId: 'x', status: 'planned' }] }
    const n = rollWeek(slots, [never], '2026-12-14')
    expect(n.closedPlans[0]).toMatchObject({ stage: 'past', closed: true, noRecord: true })
    expect(n.plan.days[0].recipeId).toBe('a') // the rotation did not advance
  })
  it('derives lastCooked from cooked days, a planned one that is over included, newest wins', () => {
    const plans: WeekPlan[] = [
      { weekStart: '2026-12-07', days: [{ weekday: 1, recipeId: 'a', status: 'cooked' }, { weekday: 2, recipeId: 'b', status: 'skipped' }] },
      { weekStart: '2026-12-14', days: [{ weekday: 1, recipeId: 'a', status: 'planned' }, { weekday: 5, recipeId: 'c', status: 'planned' }] },
    ]
    const last = lastCookedFrom(plans, new Date(2026, 11, 17), 'de-DE') // Thursday
    expect(last.a).toBe(new Date(2026, 11, 14, 12).getTime()) // Monday, planned and over
    expect(last.b).toBeUndefined()
    expect(last.c).toBeUndefined() // Friday is still ahead
  })
})

describe('placeNewRotationEntry', () => {
  const plan: WeekPlan = {
    weekStart: '2026-12-14', // Monday
    days: [{ weekday: 1, status: 'planned' }, { weekday: 3, status: 'planned' }, { weekday: 4, recipeId: 'x', status: 'planned' }, { weekday: 5, status: 'skipped' }],
    proposal: [{ weekday: 3, status: 'planned' }, { weekday: 4, recipeId: 'x', status: 'planned' }],
  }
  const today = '2026-12-16' // Wednesday
  it('fills a free day that is today or later, and records it in the proposal', () => {
    const r = placeNewRotationEntry(plan, 3, 'n', today, 'en-GB')
    expect(r.days.find((d) => d.weekday === 3)).toEqual({ weekday: 3, recipeId: 'n', status: 'planned' })
    expect(r.proposal?.find((d) => d.weekday === 3)?.recipeId).toBe('n')
  })
  it('replaces a different recipe the proposal held for that free day', () => {
    const p: WeekPlan = { ...plan, proposal: [{ weekday: 3, recipeId: 'old', status: 'planned' }] }
    expect(placeNewRotationEntry(p, 3, 'n', today, 'en-GB').proposal?.find((d) => d.weekday === 3)?.recipeId).toBe('n')
  })
  it('adds a missing day entry', () => {
    expect(placeNewRotationEntry(plan, 6, 'n', today, 'en-GB').days.find((d) => d.weekday === 6)?.recipeId).toBe('n')
  })
  it('never overwrites a filled or skipped day, and ignores days already past', () => {
    expect(placeNewRotationEntry(plan, 4, 'n', today, 'en-GB')).toBe(plan)
    expect(placeNewRotationEntry(plan, 5, 'n', today, 'en-GB')).toBe(plan)
    expect(placeNewRotationEntry(plan, 1, 'n', today, 'en-GB')).toBe(plan)
  })
})
