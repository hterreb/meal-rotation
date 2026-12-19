import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { addDays, weekStartFor } from '../domain/rotation'
import { putUpcoming } from './week'
import {
  addManualLine,
  buildList,
  listWeekToShow,
  plannedRecipesFor,
  loadPantryCheck,
  markShopDone,
  refreshShoppingList,
  removeLine,
  setLineChecked,
} from './list'
import type { IngredientLine, Recipe } from './types'

const WEEK = '2026-12-14'
const recipe = (id: string): Recipe => ({ id, title: id, steps: [], sourceType: 'manual', tags: {} })
const ing = (recipeId: string, rawText: string, itemId?: string): IngredientLine => ({
  id: `${recipeId}-${rawText}`,
  recipeId,
  rawText,
  itemId,
  matchConfidence: itemId ? 1 : undefined,
})

beforeEach(async () => {
  await Promise.all([db.recipes, db.ingredientLines, db.weekPlans, db.pantryItems, db.shoppingLists, db.items].map((t) => t.clear()))
  await db.recipes.bulkPut([recipe('r1'), recipe('r2')])
  await db.ingredientLines.bulkPut([
    ing('r1', '500 g spaghetti', 'spaghetti'),
    ing('r1', '2 tomatoes', 'tomato'),
    ing('r1', 'a handful of mystery herb'),
    ing('r2', '1 onion', 'onion'),
  ])
  await db.weekPlans.put({
    weekStart: WEEK,
    days: [
      { weekday: 1, recipeId: 'r1', status: 'planned' },
      { weekday: 2, recipeId: 'r2', status: 'skipped' },
    ],
  })
})

const keys = async () => (await db.shoppingLists.get(WEEK))!.lines.map((l) => l.key).sort()

describe('shopping list', () => {
  it('uses planned days only and keeps unmatched lines', async () => {
    const list = await refreshShoppingList(WEEK)
    const ids = list.lines.map((l) => l.itemId).filter(Boolean)
    expect(ids).toContain('tomato')
    expect(ids).not.toContain('onion')
    expect(list.lines.some((l) => l.text?.includes('mystery'))).toBe(true)
  })

  it('leaves a skipped day out and puts it back when planned again', async () => {
    await db.weekPlans.put({
      weekStart: WEEK,
      days: [
        { weekday: 1, recipeId: 'r1', status: 'skipped' },
        { weekday: 2, recipeId: 'r2', status: 'planned' },
      ],
    })
    const list = await refreshShoppingList(WEEK)
    expect(list.lines.map((l) => l.itemId)).toEqual(['onion'])
  })

  it('keeps typed lines and ticks across a refresh', async () => {
    await refreshShoppingList(WEEK)
    await addManualLine(WEEK, 'birthday candles')
    const before = (await db.shoppingLists.get(WEEK))!.lines
    const tomato = before.find((l) => l.itemId === 'tomato')!
    await setLineChecked(WEEK, tomato.key, true)
    const manual = before.find((l) => l.origin === 'manual')!

    const after = await refreshShoppingList(WEEK)
    expect(after.lines.find((l) => l.key === manual.key)).toMatchObject({ text: 'birthday candles', checked: false })
    expect(after.lines.find((l) => l.itemId === 'tomato')?.checked).toBe(true)
  })

  it('drops an auto line once the item is in stock', async () => {
    await refreshShoppingList(WEEK)
    await db.pantryItems.put({ itemId: 'spaghetti', state: 'in stock', isStaple: false, source: 'manual', updatedAt: 1 })
    expect((await refreshShoppingList(WEEK)).lines.some((l) => l.itemId === 'spaghetti')).toBe(false)
  })

  it('adds, matches and removes typed lines', async () => {
    await addManualLine(WEEK, '  ')
    expect(await db.shoppingLists.get(WEEK)).toBeUndefined()
    await addManualLine(WEEK, 'tomato')
    await addManualLine(WEEK, 'tomato')
    const lines = (await db.shoppingLists.get(WEEK))!.lines
    expect(lines).toHaveLength(1)
    expect(lines[0].itemId).toBe('tomato')
    await removeLine(WEEK, lines[0].key)
    expect(await keys()).toEqual([])
  })

  it('keeps a removed auto line off on refresh until a new recipe needs it', async () => {
    const list = await refreshShoppingList(WEEK)
    const tomato = list.lines.find((l) => l.itemId === 'tomato')!
    await removeLine(WEEK, tomato.key)
    expect((await refreshShoppingList(WEEK)).lines.some((l) => l.itemId === 'tomato')).toBe(false)
    await db.ingredientLines.put(ing('r2', '3 tomatoes', 'tomato'))
    await db.weekPlans.put({
      weekStart: WEEK,
      days: [
        { weekday: 1, recipeId: 'r1', status: 'planned' },
        { weekday: 2, recipeId: 'r2', status: 'planned' },
      ],
    })
    expect((await refreshShoppingList(WEEK)).lines.some((l) => l.itemId === 'tomato')).toBe(true)
  })

  it('marking the shop done sets bought items in stock and clears them', async () => {
    await refreshShoppingList(WEEK)
    const lines = (await db.shoppingLists.get(WEEK))!.lines
    const spaghetti = lines.find((l) => l.itemId === 'spaghetti')!
    await setLineChecked(WEEK, spaghetti.key, true)
    expect(await markShopDone(WEEK)).toBe(1)
    expect((await db.pantryItems.get('spaghetti'))?.state).toBe('in stock')
    expect((await db.pantryItems.get('tomato'))?.state).toBeUndefined()
    expect((await keys()).includes('spaghetti')).toBe(false)
  })

  it('marking all as bought restocks and clears every line, ticked or not', async () => {
    const { lines } = await refreshShoppingList(WEEK)
    expect(await markShopDone(WEEK, true)).toBe(lines.length)
    expect((await db.pantryItems.get('spaghetti'))?.state).toBe('in stock')
    expect((await db.pantryItems.get('tomato'))?.state).toBe('in stock')
    expect(await keys()).toEqual([])
  })

  it('pantry check lists only in-stock matches', async () => {
    await db.pantryItems.bulkPut([
      { itemId: 'tomato', state: 'in stock', isStaple: false, source: 'manual', updatedAt: 1 },
      { itemId: 'spaghetti', state: 'out', isStaple: false, source: 'manual', updatedAt: 1 },
    ])
    expect((await loadPantryCheck(WEEK)).map((i) => i.itemId)).toEqual(['tomato'])
  })
})

describe('weeks ahead', () => {
  const CUR = weekStartFor(new Date(), navigator.language)
  const NEXT = addDays(CUR, 7)
  beforeEach(async () => {
    await Promise.all([db.weekPlans, db.rotationSlots].map((t) => t.clear()))
    // Monday serves r1 this week; next week's forecast is r2 (the pointer advances).
    await db.rotationSlots.put({ id: 's1', weekday: 1, recipeIds: ['r1', 'r2'], nextIndex: 0 })
  })

  it('plannedRecipesFor reads the forecast days of an upcoming week', async () => {
    expect((await plannedRecipesFor(NEXT)).map((p) => p.recipeId)).toEqual(['r2'])
  })

  it('a fixed day of an upcoming week replaces its forecast', async () => {
    await putUpcoming(NEXT, [{ weekday: 1, recipeId: 'r1', status: 'planned' }])
    expect((await plannedRecipesFor(NEXT)).map((p) => p.recipeId)).toEqual(['r1'])
  })

  it('building a list for an upcoming week fixes it; the current week stays as it is', async () => {
    expect(await db.weekPlans.get(NEXT)).toBeUndefined()
    await buildList(NEXT)
    const row = await db.weekPlans.get(NEXT)
    expect(row?.stage).toBe('upcoming')
    expect(row?.days).toHaveLength(7)
    expect((await db.shoppingLists.get(NEXT))!.lines.some((l) => l.itemId === 'onion')).toBe(true)
  })

  it('an n-week list is stored under the first week and merges both weeks', async () => {
    await db.ingredientLines.bulkPut([ing('r2', '2 tomatoes', 'tomato')])
    const list = await buildList(CUR, 2)
    expect(list.weekStart).toBe(CUR)
    expect(list.weeks).toBe(2)
    const tomato = list.lines.find((l) => l.itemId === 'tomato')!
    expect(tomato.recipeIds.sort()).toEqual(['r1', 'r2'])
    expect(list.lines.some((l) => l.itemId === 'onion')).toBe(true)
    expect(await db.weekPlans.get(NEXT)).toBeDefined()
    // A later refresh keeps it a two-week list.
    expect((await refreshShoppingList(CUR)).weeks).toBe(2)
  })

  it('a three-week list fixes every upcoming week and covers three weeks', async () => {
    const list = await buildList(CUR, 3)
    expect(list.weeks).toBe(3)
    expect((await db.weekPlans.get(NEXT))?.stage).toBe('upcoming')
    expect((await db.weekPlans.get(addDays(CUR, 14)))?.stage).toBe('upcoming')
  })

  it('a day fixed after the list was built shows up on the next refresh of a next-week list', async () => {
    await buildList(NEXT)
    await putUpcoming(NEXT, [{ weekday: 1, recipeId: 'r1', status: 'planned' }])
    const list = await refreshShoppingList(NEXT)
    expect(list.lines.some((l) => l.itemId === 'spaghetti')).toBe(true)
  })

  it('in the second week the List tab still shows last week\'s two-week list, until this week has its own', async () => {
    const prev = addDays(CUR, -7)
    await db.shoppingLists.put({ weekStart: prev, weeks: 2, lines: [] })
    expect(await listWeekToShow(CUR)).toBe(prev)
    await db.shoppingLists.clear()
    await db.shoppingLists.put({ weekStart: addDays(CUR, -14), weeks: 3, lines: [] })
    expect(await listWeekToShow(CUR)).toBe(addDays(CUR, -14))
    await db.shoppingLists.clear()
    await db.shoppingLists.put({ weekStart: prev, weeks: 2, lines: [] })
    await db.shoppingLists.put({ weekStart: CUR, lines: [{ key: 'k', text: 'x', amounts: [], recipeIds: [], checked: false, origin: 'manual' }] })
    expect(await listWeekToShow(CUR)).toBe(CUR)
  })

  it('a refreshed multi-week list leaves out weeks that began before the current week', async () => {
    const prev = addDays(CUR, -7)
    await db.weekPlans.put({ weekStart: prev, days: [{ weekday: 1, recipeId: 'r1', status: 'planned' }], stage: 'past', closed: true })
    const list = await refreshShoppingList(prev, 2)
    expect(list.lines.some((l) => l.itemId === 'spaghetti')).toBe(false)
  })
})
