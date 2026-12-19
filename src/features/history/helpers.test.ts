import { describe, expect, it } from 'vitest'
import { choiceOf, summaryLine, weekdaysOf } from './helpers'
import type { WeekSummary } from '../../domain/weeks'

const sum = (p: Partial<WeekSummary>): WeekSummary => ({ cooked: 0, leftovers: 0, other: 0, notCooked: 0, skipped: 0, unconfirmed: 0, planned: 0, ...p })

describe('summaryLine', () => {
  it('lists counts above zero', () => {
    expect(summaryLine(sum({ cooked: 5, skipped: 1, leftovers: 1 }), 'en')).toBe('5 cooked, 1 leftovers, 1 skipped')
    expect(summaryLine(sum({ cooked: 5, skipped: 1, leftovers: 1 }), 'de')).toBe('5 gekocht, 1 Reste, 1 ausgelassen')
  })
  it('merges unconfirmed and planned', () => {
    expect(summaryLine(sum({ unconfirmed: 2, planned: 1, notCooked: 1 }), 'en')).toBe('1 not cooked, 3 planned')
  })
  it('is empty when nothing is planned', () => {
    expect(summaryLine(sum({}), 'en')).toBe('')
  })
})

describe('choiceOf', () => {
  it('restores each outcome', () => {
    expect(choiceOf({ weekday: 1, recipeId: 'a', status: 'planned' })).toBe('planned')
    expect(choiceOf({ weekday: 1, recipeId: 'a', status: 'other', cookedInstead: { title: 'Omelette' } })).toEqual({ other: { title: 'Omelette' } })
    expect(choiceOf({ weekday: 1, status: 'skipped' })).toBeUndefined()
  })
})

describe('weekdaysOf', () => {
  it('follows the locale week start', () => {
    expect(weekdaysOf('de-DE')[0]).toBe(1)
    expect(weekdaysOf('en-US')[0]).toBe(7)
  })
})
