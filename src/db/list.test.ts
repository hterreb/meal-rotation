import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { addDays, weekStartFor } from '../domain/rotation'
import { putUpcoming } from './week'
import {
  addManualLine,
  buildList,
  listWeekToShow,
  plannedRecipesFor,
  loadPantryCheck,
  markExported,
  markShopDone,
  moveTypedLines,
  refreshShoppingList,
  removeLine,
  setLineChecked,
} from './list'
import type { IngredientLine, PlannedDay, Recipe } from './types'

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
    expect((await markShopDone(WEEK)).count).toBe(1)
    expect((await db.pantryItems.get('spaghetti'))?.state).toBe('in stock')
    expect((await db.pantryItems.get('tomato'))?.state).toBeUndefined()
    expect((await keys()).includes('spaghetti')).toBe(false)
  })

  it('marking all as bought restocks and clears every line, ticked or not', async () => {
    const { lines } = await refreshShoppingList(WEEK)
    expect((await markShopDone(WEEK, true)).count).toBe(lines.length)
    expect((await db.pantryItems.get('spaghetti'))?.state).toBe('in stock')
    expect((await db.pantryItems.get('tomato'))?.state).toBe('in stock')
    expect(await keys()).toEqual([])
  })

  it('Undo of a done shop brings back the lines, their ticks and the pantry; a line typed since stays', async () => {
    const id = db.recipes.toCollection().primaryKeys()
    await db.ingredientLines.put({ id: 'zz-unknown', recipeId: String((await id)[0]), rawText: 'zorbo beans', itemText: 'zorbo beans' })
    await db.pantryItems.put({ itemId: 'tomato', state: 'out', isStaple: false, source: 'manual', updatedAt: 1 })
    const { lines } = await refreshShoppingList(WEEK)
    expect(lines.some((l) => !l.itemId)).toBe(true) // bought without an item: recorded as removed
    await setLineChecked(WEEK, lines[0].key, true)
    const before = (await db.shoppingLists.get(WEEK))!.lines
    const { undo } = await markShopDone(WEEK, true)
    await addManualLine(WEEK, 'coffee')
    await undo()

    const after = (await db.shoppingLists.get(WEEK))!.lines
    const byKey = (a: { key: string }, b: { key: string }) => a.key.localeCompare(b.key)
    expect(after.filter((l) => l.itemId !== 'coffee').sort(byKey)).toEqual([...before].sort(byKey))
    expect(after.some((l) => l.itemId === 'coffee')).toBe(true)
    expect(await db.pantryItems.get('tomato')).toMatchObject({ state: 'out', updatedAt: 1 })
    expect(await db.pantryItems.get('spaghetti')).toBeUndefined()
    // A rebuild keeps them: nothing is still recorded as bought.
    expect((await refreshShoppingList(WEEK)).lines.length).toBe(after.length)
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
  afterEach(() => vi.useRealTimers())
  beforeEach(async () => {
    // The first day of the week, so the current week's Monday dinner is not over yet.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${CUR}T12:00:00`))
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

describe('audit 24 December 2026 (list)', () => {
  // Wednesday 16 December 2026. The week start follows the locale, as in the app.
  const NOW = new Date('2026-12-16T12:00:00')
  const CUR = weekStartFor(NOW, navigator.language)
  const NEXT = addDays(CUR, 7)
  const plan = (weekStart: string, days: PlannedDay[]) => db.weekPlans.put({ weekStart, days, stage: 'current' })
  const day = (weekday: PlannedDay['weekday'], recipeId: string, extra: Partial<PlannedDay> = {}): PlannedDay => ({ weekday, recipeId, status: 'planned', ...extra })
  const lines = async (week = CUR) => (await db.shoppingLists.get(week))?.lines ?? []
  const line = async (itemId: string, week = CUR) => (await lines(week)).find((l) => l.itemId === itemId)

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    await db.rotationSlots.clear()
    await db.recipes.put(recipe('r3'))
    await db.ingredientLines.clear()
    await db.weekPlans.clear()
    await db.ingredientLines.bulkPut([
      { ...ing('r1', '200 g flour', 'flour'), quantity: 200, unit: 'g' },
      ing('r1', 'mystery sauce'),
      { ...ing('r2', '500 g flour', 'flour'), quantity: 500, unit: 'g' },
      ing('r3', 'flour', 'flour'),
    ])
    await plan(CUR, [day(5, 'r1')])
  })
  afterEach(() => vi.useRealTimers())

  it('N8: leaves out days before today, and includes a dinner moved to today or later', async () => {
    await plan(CUR, [day(2, 'r1'), day(3, 'r2')])
    await refreshShoppingList(CUR)
    expect((await line('flour'))?.recipeIds).toEqual(['r2'])
    await db.pantryItems.put({ itemId: 'flour', state: 'in stock', isStaple: false, source: 'manual', updatedAt: 1 })
    expect((await loadPantryCheck(CUR))[0].recipeIds).toEqual(['r2'])
    await db.pantryItems.clear()
    await plan(CUR, [day(4, 'r1'), day(3, 'r2')])
    await refreshShoppingList(CUR)
    expect((await line('flour'))?.recipeIds.sort()).toEqual(['r1', 'r2'])
  })

  it('N9: a bought line without a catalog item stays away until a new recipe needs it', async () => {
    await refreshShoppingList(CUR)
    await markShopDone(CUR, true)
    await db.pantryItems.clear()
    await refreshShoppingList(CUR)
    expect((await lines()).some((l) => l.text === 'mystery sauce')).toBe(false)
    await db.ingredientLines.put(ing('r2', 'mystery sauce'))
    await plan(CUR, [day(5, 'r1'), day(6, 'r2')])
    await refreshShoppingList(CUR)
    expect((await lines()).some((l) => l.text === 'mystery sauce')).toBe(true)
  })

  it('N9: the same recipe in a week added to the list, or in a later list, brings the line back', async () => {
    await putUpcoming(NEXT, [day(5, 'r1')])
    await refreshShoppingList(CUR, 1)
    await markShopDone(CUR, true)
    expect((await buildList(CUR, 1)).lines).toEqual([])
    expect((await buildList(CUR, 2)).lines.some((l) => l.text === 'mystery sauce')).toBe(true)
    expect((await buildList(NEXT)).lines.some((l) => l.text === 'mystery sauce')).toBe(true)
  })

  it('N9: a two-week list keeps a bought line away when both weeks were bought', async () => {
    await putUpcoming(NEXT, [day(5, 'r1')])
    await buildList(CUR, 2)
    await markShopDone(CUR, true)
    expect((await refreshShoppingList(CUR)).lines).toEqual([])
  })

  it.each([
    ['more of the same unit', '500 g flour', { quantity: 500, unit: 'g' }, false],
    ['a unit that does not add up', '1 cup flour', { quantity: 1, unit: 'cup' }, false],
    ['a new recipe with no amount', 'flour', {}, false],
  ])('N10: a tick goes when the need grows: %s', async (_, rawText, amount, kept) => {
    await refreshShoppingList(CUR)
    await setLineChecked(CUR, 'flour', true)
    await db.ingredientLines.put({ ...ing('r3', rawText, 'flour'), id: 'r3-flour', ...amount })
    await db.ingredientLines.where('recipeId').equals('r3').and((l) => l.id !== 'r3-flour').delete()
    await plan(CUR, [day(5, 'r1'), day(6, 'r3')])
    await refreshShoppingList(CUR)
    expect((await line('flour'))?.checked).toBe(kept)
  })

  it('N10: a tick stays when the need did not grow', async () => {
    await plan(CUR, [day(5, 'r1'), day(6, 'r2')])
    await refreshShoppingList(CUR)
    await setLineChecked(CUR, 'flour', true)
    await plan(CUR, [day(5, 'r1')])
    await refreshShoppingList(CUR)
    expect((await line('flour'))?.checked).toBe(true)
  })

  it('N14: typed lines keep their amount', async () => {
    await addManualLine(CUR, '6 eggs')
    await addManualLine(CUR, '2 birthday candles')
    expect(await line('egg')).toMatchObject({ amounts: [{ quantity: 6 }] })
    expect((await lines()).find((l) => l.text === 'birthday candles')?.amounts).toEqual([{ quantity: 2 }])
  })

  it('N14: typing an item that is on the list adds the amount or unticks it', async () => {
    expect(await addManualLine(CUR, '6 eggs')).toBe(true)
    expect(await addManualLine(CUR, '4 eggs')).toBe(true)
    expect(await line('egg')).toMatchObject({ amounts: [{ quantity: 10 }] })
    expect(await addManualLine(CUR, 'eggs')).toBe(false)
    await setLineChecked(CUR, (await line('egg'))!.key, true)
    expect(await addManualLine(CUR, 'eggs')).toBe(true)
    expect((await line('egg'))?.checked).toBe(false)
    await addManualLine(CUR, 'birthday candles')
    await addManualLine(CUR, 'Birthday Candles')
    expect((await lines()).filter((l) => !l.itemId)).toHaveLength(1)
  })

  it.each(['typed first', 'planned first'])('N14: a typed and a planned line are one row and keep the typed amount (%s)', async (order) => {
    if (order === 'planned first') await refreshShoppingList(CUR)
    await addManualLine(CUR, '1 kg flour')
    await refreshShoppingList(CUR)
    await refreshShoppingList(CUR)
    expect((await lines()).filter((l) => l.itemId === 'flour')).toHaveLength(1)
    expect(await line('flour')).toMatchObject({ amounts: [{ quantity: 1.2, unit: 'kg' }], recipeIds: ['r1'] })
    // The plan no longer needs it: the typed amount stays.
    await plan(CUR, [])
    await refreshShoppingList(CUR)
    expect(await line('flour')).toMatchObject({ amounts: [{ quantity: 1, unit: 'kg' }], recipeIds: [], origin: 'manual' })
  })

  it('N15: open typed lines move to the new week once, also after skipped weeks', async () => {
    const old = addDays(CUR, -21)
    await addManualLine(old, 'toilet paper')
    await addManualLine(old, '6 eggs')
    await addManualLine(old, 'candles')
    await setLineChecked(old, (await lines(old)).find((l) => l.text === 'candles')!.key, true)
    await addManualLine(addDays(CUR, -14), '2 eggs')
    await moveTypedLines()
    await moveTypedLines()
    expect(await line('egg')).toMatchObject({ amounts: [{ quantity: 8 }], checked: false })
    expect((await lines()).map((l) => l.itemId ?? l.text).sort()).toEqual(['egg', 'toilet_roll'])
    expect((await lines(old)).map((l) => l.text)).toEqual(['candles'])
    expect(await lines(addDays(CUR, -14))).toEqual([])
  })

  it('N15: a multi-week list that covers today keeps its lines and receives older typed lines', async () => {
    const prev = addDays(CUR, -7)
    await addManualLine(prev, 'candles')
    await db.shoppingLists.update(prev, { weeks: 2 })
    await addManualLine(addDays(CUR, -28), 'toilet paper')
    await moveTypedLines()
    expect((await lines(prev)).length).toBe(2)
    expect(await lines(CUR)).toEqual([])
    expect(await listWeekToShow(CUR)).toBe(prev)
    // A list built for this week takes over, with the typed lines.
    await buildList(CUR)
    expect(await listWeekToShow(CUR)).toBe(CUR)
    expect((await lines()).filter((l) => l.origin === 'manual')).toHaveLength(2)
    expect((await lines(prev)).filter((l) => l.origin === 'manual')).toEqual([])
  })

  it.each([2, 3] as const)('N18: ×%i scales a recipe with no servings value', async (times) => {
    await plan(CUR, [day(5, 'r1', { batchMultiplier: times })])
    await refreshShoppingList(CUR)
    expect((await line('flour'))?.amounts).toEqual([{ quantity: 200 * times, unit: 'g' }])
  })

  it('N54: a line typed while the shop is marked done or sent is not lost', async () => {
    await refreshShoppingList(CUR)
    await Promise.all([markShopDone(CUR, true), addManualLine(CUR, 'zorbo beans')])
    expect((await lines()).map((l) => l.text)).toContain('zorbo beans')
    await Promise.all([markExported(CUR), addManualLine(CUR, 'quux powder')])
    expect((await lines()).map((l) => l.text)).toContain('quux powder')
  })
})
