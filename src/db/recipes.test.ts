import { describe, expect, it } from 'vitest'
import { listsWithoutRecipe, plansWithoutRecipe, slotsWithoutRecipe, withStorage } from './recipes'
import type { Recipe, RotationSlot, ShoppingList, WeekPlan } from './types'

describe('slotsWithoutRecipe', () => {
  it('removes the recipe from every weekday and keeps the others', () => {
    const slots: RotationSlot[] = [
      { id: 's1', weekday: 1, recipeIds: ['a', 'b'], nextIndex: 0 },
      { id: 's3', weekday: 3, recipeIds: ['b'], nextIndex: 0 },
      { id: 's5', weekday: 5, recipeIds: ['c'], nextIndex: 0 },
    ]
    const out = slotsWithoutRecipe(slots, 'b')
    expect(out.map((s) => s.recipeIds)).toEqual([['a'], [], ['c']])
    expect(out[1].nextIndex).toBe(0)
  })
})

describe('plansWithoutRecipe', () => {
  const plan = (weekStart: string): WeekPlan => ({
    weekStart,
    days: [
      { weekday: 1, recipeId: 'x', status: 'planned' },
      { weekday: 2, recipeId: 'x', status: 'skipped' },
      { weekday: 3, recipeId: 'y', status: 'planned' },
    ],
  })
  it('clears the recipe in current and future weeks, keeps skipped status', () => {
    const [p] = plansWithoutRecipe([plan('2026-12-14')], 'x', '2026-12-18')
    expect(p.days).toEqual([
      { weekday: 1, status: 'planned' },
      { weekday: 2, status: 'skipped' },
      { weekday: 3, recipeId: 'y', status: 'planned' },
    ])
  })
  it('leaves finished weeks alone', () => {
    expect(plansWithoutRecipe([plan('2026-12-07')], 'x', '2026-12-18')).toEqual([])
  })
})

describe('listsWithoutRecipe', () => {
  const list: ShoppingList = {
    weekStart: '2026-12-14',
    lines: [
      { key: 'a', amounts: [], recipeIds: ['x'], checked: false, origin: 'auto' },
      { key: 'b', amounts: [], recipeIds: ['x', 'y'], checked: true, origin: 'auto' },
      { key: 'c', amounts: [], recipeIds: [], checked: false, origin: 'manual' },
      { key: 'd', amounts: [], recipeIds: ['y'], checked: false, origin: 'auto' },
    ],
  }
  it('drops the id from every line and removes auto lines left without a recipe', () => {
    const [out] = listsWithoutRecipe([list], 'x')
    expect(out.lines.map((l) => [l.key, l.recipeIds])).toEqual([['b', ['y']], ['c', []], ['d', ['y']]])
  })
  it('leaves lists that never used the recipe alone', () => {
    expect(listsWithoutRecipe([list], 'z')).toEqual([])
  })
})

describe('withStorage', () => {
  const base: Recipe = { id: 'r', title: 'Bread', servings: 4, steps: [], sourceType: 'manual', tags: {}, freezable: 'yes', containsCookedRice: true }
  it('sets traits and removes a key set to undefined', () => {
    const out = withStorage(base, { keepsAtRoomTemp: true, roomTempDays: 3, containsCookedRice: undefined })
    expect(out.keepsAtRoomTemp).toBe(true)
    expect(out.roomTempDays).toBe(3)
    expect(out.freezable).toBe('yes')
    expect('containsCookedRice' in out).toBe(false)
  })
})
