import { describe, expect, it } from 'vitest'
import type { PlannedDay } from '../../db/types'
import type { BalanceInput } from '../../domain/balance'
import type { Rating } from '../../domain/nutrition'
import { balanceFrom } from './balance'
import { formatScore, pastDinners, summariseWeek } from './weekSummary'

const rating = (score: number, label: Rating['label']): Rating => ({ score, label, levels: { energy: 'low', fat: 'low', saturates: 'low', sugars: 'low', salt: 'low' }, plus: { fibre: false, vegetables: false } })
const R: Record<string, Rating> = { a: rating(10, 'light'), b: rating(6, 'medium'), c: rating(3, 'rich'), d: rating(3, 'rich') }
const day = (weekday: PlannedDay['weekday'], x: Partial<PlannedDay>): PlannedDay => ({ weekday, status: 'planned', ...x })
const input = (extra: Partial<Parameters<typeof balanceFrom>[0]> = {}): BalanceInput =>
  balanceFrom({ ratingOf: (id) => R[id], factsOf: () => undefined, recipes: [], leftovers: [{ id: 'l1', recipeId: 'a' } as never], checksOff: [], ...extra })

describe('summariseWeek', () => {
  it('scores three labelled dinners and counts a leftover day once, with its recipe', () => {
    const s = summariseWeek([day(1, { recipeId: 'b' }), day(2, { recipeId: 'c' }), day(3, { leftoverId: 'l1' }), day(4, { status: 'skipped', recipeId: 'd' })], input())
    expect(s.dinners).toBe(3)
    expect(s.score).toBe(6.3)
    expect(s.split).toEqual({ light: 1, medium: 1, rich: 1 })
    expect(s.checks).toHaveLength(6)
  })
  it('gives no score below three labelled dinners but keeps the checks; checks that are off are not counted', () => {
    const s = summariseWeek([day(1, { recipeId: 'a' }), day(2, { recipeId: 'zz' })], input({ checksOff: ['fish', 'meat'] }))
    expect(s.dinners).toBe(2)
    expect(s.score).toBeUndefined()
    expect(s.checks.map((c) => c.check)).toEqual(['vegetables', 'pulses', 'wholegrain', 'variety'])
  })
  it('an empty week has no dinners', () => {
    expect(summariseWeek([day(1, {})], input()).dinners).toBe(0)
  })
})

describe('pastDinners', () => {
  it('drops days not cooked and counts "something else" with the recipe cooked instead', () => {
    const out = pastDinners([day(1, { recipeId: 'a', status: 'cooked' }), day(2, { recipeId: 'b', status: 'notCooked' }), day(3, { recipeId: 'c', status: 'other', cookedInstead: { recipeId: 'd', title: 'D' } }), day(4, { recipeId: 'c', status: 'other', cookedInstead: { title: 'Takeaway' } })])
    expect(out.map((d) => [d.weekday, d.status, d.recipeId])).toEqual([[1, 'cooked', 'a'], [2, 'skipped', 'b'], [3, 'cooked', 'd'], [4, 'skipped', 'c']])
  })
})

describe('formatScore', () => {
  it('one decimal with the language decimal mark', () => {
    expect(formatScore(7, 'en')).toBe('7.0')
    expect(formatScore(6.3, 'de')).toBe('6,3')
  })
})
