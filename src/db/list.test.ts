import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import {
  addManualLine,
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
