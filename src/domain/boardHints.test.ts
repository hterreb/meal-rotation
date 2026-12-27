import { describe, expect, it } from 'vitest'
import type { Leftover, Recipe, RotationSlot } from '../db/types'
import { bestOtherRecipe, eatNext, rotationHint } from './boardHints'
import type { SuggestInput } from './suggest'

const lo = (id: string, extra: Partial<Leftover> = {}): Leftover => ({
  id, batchId: id, title: id, place: 'fridge', portionsLeft: 2, cookedOn: '2026-12-14', storedOn: '2026-12-14', eatBy: '2026-12-18', eatByOrigin: 'guidance', ...extra,
})
const recipe = (id: string): Recipe => ({ id, title: id, steps: [], sourceType: 'manual', tags: {} })
const slot = (weekday: RotationSlot['weekday'], ...recipeIds: string[]): RotationSlot => ({ id: `slot-${weekday}`, weekday, recipeIds, nextIndex: 0 })

describe('eatNext', () => {
  it('takes the soonest date that is open, not planned and not past', () => {
    const list = [
      lo('past', { eatBy: '2026-12-15' }),
      lo('planned', { eatBy: '2026-12-16' }),
      lo('closed', { eatBy: '2026-12-16', closedAt: 1 }),
      lo('frozen', { place: 'freezer', eatBy: undefined }),
      lo('later', { eatBy: '2026-12-19' }),
      lo('soon', { eatBy: '2026-12-17' }),
    ]
    expect(eatNext(list, new Set(['planned']), '2026-12-16')?.leftover.id).toBe('soon')
    expect(eatNext(list.slice(0, 4), new Set(['planned']), '2026-12-16')).toBeUndefined()
  })
})

describe('rotationHint', () => {
  const ids = new Set(['a', 'b'])
  it('names the first weekday with exactly one recipe', () => {
    expect(rotationHint([slot(3, 'a', 'b'), slot(4, 'b'), slot(5, 'a')], [3, 4, 5], ids)).toEqual({ weekday: 4, recipeId: 'b' })
  })
  it('is silent without a second recipe, or for a deleted one', () => {
    expect(rotationHint([slot(3, 'a')], [3], new Set(['a']))).toBeUndefined()
    expect(rotationHint([slot(3, 'gone')], [3], ids)).toBeUndefined()
    expect(rotationHint([], [3], ids)).toBeUndefined()
  })
})

describe('bestOtherRecipe', () => {
  const input = (ids: string[]): SuggestInput => ({
    recipes: ids.map(recipe), lines: [], inStock: new Set(), isPerishable: () => false, dayProfiles: [],
    plan: { weekStart: '2026-12-14', days: [{ weekday: 1, recipeId: 'a', status: 'planned' }, { weekday: 2, recipeId: 'b', status: 'planned' }] },
    today: '2026-12-16',
  })
  it('prefers a recipe the week does not hold, also for a day that is over', () => {
    expect(bestOtherRecipe(input(['a', 'b', 'c']), 1, 'a')).toBe('c')
  })
  it('takes one of the week when there is no other, and nothing when there is only this one', () => {
    expect(bestOtherRecipe(input(['a', 'b']), 1, 'a')).toBe('b')
    expect(bestOtherRecipe(input(['a']), 1, 'a')).toBeUndefined()
  })
})
