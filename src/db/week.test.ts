import { describe, expect, it } from 'vitest'
import type { RotationSlot, WeekPlan } from './types'
import { isPlanningTime, proposeNext, rollWeek } from './week'

const slots: RotationSlot[] = [{ id: 's1', weekday: 1, recipeIds: ['a', 'b', 'c'], nextIndex: 0 }]
const week1: WeekPlan = {
  weekStart: '2026-12-07',
  days: [{ weekday: 1, recipeId: 'a', status: 'planned' }],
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
    const week2: WeekPlan = { weekStart: '2026-12-14', days: [{ weekday: 1, recipeId: 'b', status: 'planned' }], proposal: [{ weekday: 1, recipeId: 'b', status: 'planned' }] }
    expect(rollWeek(slots, [week2, week1], '2026-12-21').plan.days[0].recipeId).toBe('c')
  })
  it('previews next week without changing the slots', () => {
    expect(proposeNext(slots, week1).days[0].recipeId).toBe('b')
    expect(slots[0].nextIndex).toBe(0)
  })
  it('shows next week from the planning day on (Saturday, Monday start)', () => {
    const wk = '2026-12-14'
    expect(isPlanningTime(new Date(2026, 11, 18), wk, 6, 'de-DE')).toBe(false) // Friday
    expect(isPlanningTime(new Date(2026, 11, 19), wk, 6, 'de-DE')).toBe(true) // Saturday
    expect(isPlanningTime(new Date(2026, 11, 20), wk, 6, 'de-DE')).toBe(true)
  })
})
