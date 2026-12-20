import { describe, expect, it } from 'vitest'
import { cleanUserNutrition, listsWithoutRecipe, plansWithoutRecipe, slotsWithoutRecipe, withStorage } from './recipes'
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
  const days = (p: WeekPlan) => p.days
  it('current week: days from today on lose the recipe (skipped stays skipped), earlier days keep it and its title', () => {
    const p: WeekPlan = { ...plan('2026-12-14'), days: [...plan('2026-12-14').days, { weekday: 5, recipeId: 'x', status: 'planned' }] }
    const [out] = plansWithoutRecipe([p], 'x', '2026-12-16', 'Lasagne', 'de-DE') // Wednesday
    expect(days(out)).toEqual([
      { weekday: 1, recipeId: 'x', status: 'planned', titleAtTheTime: 'Lasagne' },
      { weekday: 2, recipeId: 'x', status: 'skipped', titleAtTheTime: 'Lasagne' },
      { weekday: 3, recipeId: 'y', status: 'planned' },
      { weekday: 5, status: 'planned' },
    ])
  })
  it('a cooked or replaced day from today on keeps the recipe and its title', () => {
    const p: WeekPlan = { weekStart: '2026-12-14', days: [{ weekday: 5, recipeId: 'x', status: 'cooked' }, { weekday: 6, recipeId: 'x', status: 'other', cookedInstead: { title: 'Soup' } }, { weekday: 7, recipeId: 'x', status: 'planned' }] }
    const [out] = plansWithoutRecipe([p], 'x', '2026-12-16', 'Lasagne', 'de-DE')
    expect(days(out)).toEqual([
      { weekday: 5, recipeId: 'x', status: 'cooked', titleAtTheTime: 'Lasagne' },
      { weekday: 6, recipeId: 'x', status: 'other', cookedInstead: { title: 'Soup' }, titleAtTheTime: 'Lasagne' },
      { weekday: 7, status: 'planned' },
    ])
  })
  it('past weeks keep the recipe and get its title', () => {
    const [out] = plansWithoutRecipe([plan('2026-12-07')], 'x', '2026-12-18', 'Lasagne', 'de-DE')
    expect(days(out)[0]).toEqual({ weekday: 1, recipeId: 'x', status: 'planned', titleAtTheTime: 'Lasagne' })
  })
  it('upcoming weeks: the fixed day becomes free (dropped), a skipped day stays skipped, an empty row has no days', () => {
    const [out] = plansWithoutRecipe([plan('2026-12-21')], 'x', '2026-12-18', 'Lasagne', 'de-DE')
    expect(days(out)).toEqual([{ weekday: 2, status: 'skipped' }, { weekday: 3, recipeId: 'y', status: 'planned' }])
    expect(plansWithoutRecipe([{ weekStart: '2026-12-21', days: [{ weekday: 1, recipeId: 'x', status: 'planned' }] }], 'x', '2026-12-18')[0].days).toEqual([])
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

describe('cleanUserNutrition', () => {
  it('keeps finite numbers of 0 or more and drops the rest', () => {
    expect(cleanUserNutrition({ energyKcal: 480, fat: 0, salt: -1, fibre: NaN, protein: undefined, sugars: Infinity })).toEqual({ energyKcal: 480, fat: 0 })
  })
  it('returns undefined when nothing is left, so the estimate comes back', () => {
    expect(cleanUserNutrition({})).toBeUndefined()
    expect(cleanUserNutrition(undefined)).toBeUndefined()
    expect(cleanUserNutrition({ fat: -2 })).toBeUndefined()
  })
})
