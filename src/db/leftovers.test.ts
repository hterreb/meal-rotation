import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import {
  ateOne, clearPast, getLeftovers, logLeftovers, markDayDone, moveTo, planLeftover, restoreLeftovers, setBatchMultiplier, setPortions, setUserEatBy, throwAway, unmarkDayDone, unplanLeftover,
} from './leftovers'
import { plannedRecipesFor } from './list'
import { updateSettings } from './settings'
import type { Recipe } from './types'

const WEEK = '2026-12-14' // Monday
const TODAY = '2026-12-14'
const recipe = (id: string, o: Partial<Recipe> = {}): Recipe => ({ id, title: id, steps: [], sourceType: 'manual', tags: {}, ...o })

beforeEach(async () => {
  await Promise.all([db.recipes, db.ingredientLines, db.weekPlans, db.settings, db.cookedBatches, db.leftovers].map((t) => t.clear()))
  await updateSettings({ fridgeDays: 2 }) // Strict: the dates below count 2 fridge days
  await db.recipes.bulkPut([recipe('lasagne'), recipe('risotto'), recipe('bread', { keepsAtRoomTemp: true, roomTempDays: 3 }), recipe('soup', { servings: 2 })])
  await db.ingredientLines.bulkPut([
    { id: 'i1', recipeId: 'risotto', rawText: '200 g rice', itemId: 'rice' },
    { id: 'i2', recipeId: 'soup', rawText: '400 g potato', itemId: 'potato', quantity: 400, unit: 'g' },
  ])
  await db.weekPlans.put({ weekStart: WEEK, days: [{ weekday: 1, recipeId: 'soup', status: 'planned' }] })
})

const log = (o = {}) => logLeftovers({ recipeId: 'lasagne', title: 'Lasagne', cookedOn: TODAY, splits: [{ place: 'fridge', portions: 3 }], ...o }, TODAY)

describe('logLeftovers', () => {
  it('writes one batch and one leftover per split, with eat-by from the profile', async () => {
    const out = await log({ splits: [{ place: 'fridge', portions: 2 }, { place: 'freezer', portions: 4 }, { place: 'fridge', portions: 0 }] })
    expect(out).toHaveLength(2)
    expect(await db.cookedBatches.count()).toBe(1)
    expect((await db.cookedBatches.toArray())[0].portionsCooked).toBe(6)
    expect(out[0]).toMatchObject({ place: 'fridge', eatBy: '2026-12-16', guidanceEatBy: '2026-12-16', eatByOrigin: 'guidance' })
    expect(out[1]).toMatchObject({ place: 'freezer', eatBy: undefined, frozenOn: TODAY })
  })
  it('reads the profile from settings: Strict gives rice 1 day, Relaxed 3 days and flags the rice rule', async () => {
    expect((await log({ recipeId: 'risotto', title: 'Risotto' }))[0].eatBy).toBe('2026-12-15')
    await updateSettings({ fridgeDays: 4 })
    expect((await log())[0].eatBy).toBe('2026-12-18')
    const [risotto] = await log({ recipeId: 'risotto', title: 'Risotto' })
    expect(risotto).toMatchObject({ eatBy: '2026-12-17', rice: true })
  })
  it('counts from the cooked date, so a late log can already be past', async () => {
    expect((await log({ cookedOn: '2026-12-10' }))[0].eatBy).toBe('2026-12-12')
  })
  it('uses the recipe days for the kitchen and marks the origin', async () => {
    const [l] = await log({ recipeId: 'bread', title: 'Bread', splits: [{ place: 'kitchen', portions: 5 }] })
    expect(l).toMatchObject({ eatBy: '2026-12-17', eatByOrigin: 'recipe' })
  })
  it('throws on bad input', async () => {
    await expect(log({ splits: [{ place: 'fridge', portions: 21 }] })).rejects.toThrow()
    await expect(log({ splits: [{ place: 'fridge', portions: 1.5 }] })).rejects.toThrow()
    await expect(log({ splits: [{ place: 'fridge', portions: 0 }] })).rejects.toThrow()
    await expect(log({ cookedOn: '2026-12-06' })).rejects.toThrow() // 8 days back
    await expect(log({ cookedOn: '2026-12-15' })).rejects.toThrow() // future
    await expect(log({ splits: [{ place: 'kitchen', portions: 1 }] })).rejects.toThrow() // lasagne is not a room-temperature dish
    await expect(log({ recipeId: undefined, title: 'Pizza', splits: [{ place: 'kitchen', portions: 1 }] })).rejects.toThrow()
    expect(await db.leftovers.count()).toBe(0)
  })
  it('keeps the leftover when its recipe is deleted', async () => {
    await log()
    await db.recipes.delete('lasagne')
    expect((await getLeftovers())[0]).toMatchObject({ title: 'Lasagne', recipeId: 'lasagne' })
  })
})

describe('change a leftover', () => {
  it('ate one counts down and closes at 0; closed ones leave the open list', async () => {
    const [l] = await log({ splits: [{ place: 'fridge', portions: 2 }] })
    await ateOne(l.id)
    expect((await getLeftovers())[0].portionsLeft).toBe(1)
    await ateOne(l.id)
    expect(await getLeftovers()).toEqual([])
    await expect(ateOne(l.id)).rejects.toThrow()
  })
  it('setPortions validates', async () => {
    const [l] = await log()
    await setPortions(l.id, 5)
    expect((await getLeftovers())[0].portionsLeft).toBe(5)
    await expect(setPortions(l.id, 2.5)).rejects.toThrow()
  })
  it('moves fridge to freezer and back; refuses a second freeze', async () => {
    const [l] = await log()
    await moveTo(l.id, 'freezer', TODAY)
    expect((await db.leftovers.get(l.id))!.eatBy).toBeUndefined()
    await moveTo(l.id, 'fridge', '2026-12-20')
    expect(await db.leftovers.get(l.id)).toMatchObject({ place: 'fridge', thawedOn: '2026-12-20', eatBy: '2026-12-21' })
    await expect(moveTo(l.id, 'freezer', '2026-12-20')).rejects.toThrow()
  })
  it('a later user date needs no confirmation and keeps the guidance date', async () => {
    const [l] = await log()
    await setUserEatBy(l.id, '2026-12-20', TODAY)
    expect(await db.leftovers.get(l.id)).toMatchObject({ eatBy: '2026-12-20', guidanceEatBy: '2026-12-16', eatByOrigin: 'user' })
    await setUserEatBy(l.id, '2026-12-16', TODAY)
    expect((await db.leftovers.get(l.id))!.eatByOrigin).toBe('guidance')
  })
  it('clearPast closes only past fridge leftovers', async () => {
    await log({ cookedOn: '2026-12-08' }) // eat by 10th
    await log()
    const cleared = await clearPast(TODAY)
    expect(cleared).toHaveLength(1)
    expect(await getLeftovers()).toHaveLength(1)
    await restoreLeftovers(...cleared) // Undo
    expect(await getLeftovers()).toHaveLength(2)
    expect(await db.leftovers.get(cleared[0].id)).toMatchObject({ portionsLeft: cleared[0].portionsLeft, eatBy: '2026-12-10' })
  })
})

describe('planning', () => {
  it('writes a leftover day with no recipeId, and rejects a too-late day', async () => {
    const [l] = await log()
    await planLeftover(WEEK, 2, l.id, 3, TODAY, 'de-DE')
    expect((await db.weekPlans.get(WEEK))!.days.find((d) => d.weekday === 2)).toEqual({ weekday: 2, leftoverId: l.id, portionsPlanned: 3, status: 'planned' })
    await expect(planLeftover(WEEK, 4, l.id, 3, TODAY, 'de-DE')).rejects.toThrow() // Thursday, eat by Wednesday
    await expect(planLeftover(WEEK, 3, l.id, 4, TODAY, 'de-DE')).rejects.toThrow() // more than left
    await unplanLeftover(WEEK, 2)
    expect((await db.weekPlans.get(WEEK))!.days.find((d) => d.weekday === 2)).toEqual({ weekday: 2, status: 'planned' })
  })
  it('marking a leftover day done subtracts the portions, closes at 0, and undo restores them', async () => {
    const [l] = await log({ splits: [{ place: 'fridge', portions: 3 }] })
    await planLeftover(WEEK, 2, l.id, 2, TODAY, 'de-DE')
    await markDayDone(WEEK, 2)
    expect(await db.leftovers.get(l.id)).toMatchObject({ portionsLeft: 1 })
    await unmarkDayDone(WEEK, 2)
    expect((await db.leftovers.get(l.id))!.portionsLeft).toBe(3)
    await unplanLeftover(WEEK, 2)
    await planLeftover(WEEK, 2, l.id, 3, TODAY, 'de-DE')
    await markDayDone(WEEK, 2)
    expect(await getLeftovers()).toEqual([])
    await unmarkDayDone(WEEK, 2)
    expect((await getLeftovers())[0].portionsLeft).toBe(3)
  })
  it('marking a recipe day done only sets the status', async () => {
    await markDayDone(WEEK, 1)
    expect((await db.weekPlans.get(WEEK))!.days[0]).toEqual({ weekday: 1, recipeId: 'soup', status: 'cooked' })
  })
  it('frees a planned day when the leftover is thrown away or eaten to 0', async () => {
    const [a] = await log({ splits: [{ place: 'fridge', portions: 1 }] })
    const [b] = await log()
    await planLeftover(WEEK, 2, a.id, 1, TODAY, 'de-DE')
    await planLeftover(WEEK, 3, b.id, 3, TODAY, 'de-DE')
    await ateOne(a.id)
    await throwAway(b.id)
    const days = (await db.weekPlans.get(WEEK))!.days
    expect(days.filter((d) => d.leftoverId)).toEqual([])
    expect(days.find((d) => d.weekday === 3)).toEqual({ weekday: 3, status: 'planned' })
  })
})

describe('batch multiplier and the shopping list', () => {
  it('scales the planned recipe by the multiplier and ignores leftover days', async () => {
    await setBatchMultiplier(WEEK, 1, 3)
    const [l] = await log()
    await planLeftover(WEEK, 2, l.id, 1, TODAY, 'de-DE')
    const planned = await plannedRecipesFor(WEEK)
    expect(planned).toHaveLength(1)
    expect(planned[0]).toMatchObject({ recipeId: 'soup', baseServings: 2, servings: 6 })
    await setBatchMultiplier(WEEK, 1, undefined)
    expect((await plannedRecipesFor(WEEK))[0].servings).toBeUndefined()
  })
  it('scales a recipe without servings as one serving', async () => {
    await db.weekPlans.put({ weekStart: WEEK, days: [{ weekday: 1, recipeId: 'lasagne', status: 'planned', batchMultiplier: 2 }] })
    expect((await plannedRecipesFor(WEEK))[0]).toMatchObject({ baseServings: 1, servings: 2 })
  })
})

describe('review fixes', () => {
  const day = async (w: number, ws = WEEK) => (await db.weekPlans.get(ws))!.days.find((d) => d.weekday === w)!

  it('ticking the last portion keeps the day cooked and does not resurrect it from a stale plan', async () => {
    const [l] = await log({ splits: [{ place: 'fridge', portions: 2 }] })
    await planLeftover(WEEK, 2, l.id, 2, TODAY, 'de-DE')
    await markDayDone(WEEK, 2)
    expect(await day(2)).toMatchObject({ leftoverId: l.id, status: 'cooked', portionsTaken: 2 })
  })
  it('planLeftover refuses a leftover already planned and a taken day', async () => {
    const [l] = await log()
    await planLeftover(WEEK, 2, l.id, 1, TODAY, 'de-DE')
    await expect(planLeftover(WEEK, 3, l.id, 1, TODAY, 'de-DE')).rejects.toThrow('Already planned')
    const [m] = await log({ title: 'B' })
    await expect(planLeftover(WEEK, 2, m.id, 1, TODAY, 'de-DE')).rejects.toThrow('taken')
    await expect(planLeftover(WEEK, 1, m.id, 1, TODAY, 'de-DE')).rejects.toThrow('taken') // recipe day
  })
  it('a planned day before today does not block planning again (audit N13)', async () => {
    const [l] = await log({ splits: [{ place: 'freezer', portions: 3 }] })
    await planLeftover(WEEK, 2, l.id, 1, TODAY, 'de-DE')
    await planLeftover(WEEK, 3, l.id, 1, '2026-12-16', 'de-DE') // Wednesday: Tuesday was never ticked
    expect((await db.weekPlans.get(WEEK))!.days.filter((d) => d.leftoverId === l.id).map((d) => d.weekday)).toEqual([2, 3])
    await expect(planLeftover(WEEK, 4, l.id, 1, '2026-12-16', 'de-DE')).rejects.toThrow('Already planned') // today's day still blocks
  })
  it('confirming a second day freed by the first one leaves it free', async () => {
    const [l] = await log()
    await planLeftover(WEEK, 2, l.id, 3, TODAY, 'de-DE')
    await planLeftover(WEEK, 3, l.id, 3, '2026-12-16', 'de-DE')
    await markDayDone(WEEK, 2) // takes all 3 and frees Wednesday
    await markDayDone(WEEK, 3)
    expect((await db.weekPlans.get(WEEK))!.days.find((d) => d.weekday === 3)).toEqual({ weekday: 3, status: 'planned' })
  })
  it('unticking gives back what the tick took; "Ate 1" in between adds no phantom portions', async () => {
    const [l] = await log({ splits: [{ place: 'fridge', portions: 3 }] })
    await planLeftover(WEEK, 2, l.id, 3, TODAY, 'de-DE')
    await ateOne(l.id)
    await markDayDone(WEEK, 2) // takes 2, not 3
    await unmarkDayDone(WEEK, 2)
    expect((await db.leftovers.get(l.id))!.portionsLeft).toBe(2)
  })
  it('unticking does not reopen a leftover thrown away meanwhile', async () => {
    const [l] = await log({ splits: [{ place: 'fridge', portions: 2 }] })
    await planLeftover(WEEK, 2, l.id, 2, TODAY, 'de-DE')
    await markDayDone(WEEK, 2)
    await db.leftovers.put({ ...(await db.leftovers.get(l.id))!, portionsLeft: 1, closedAt: undefined })
    await throwAway(l.id)
    await unmarkDayDone(WEEK, 2)
    expect(await getLeftovers()).toEqual([])
  })
  it('unticking a recipe day removes its untouched log; ticking again does not duplicate', async () => {
    await markDayDone(WEEK, 1)
    await log({ weekStart: WEEK, weekday: 1, recipeId: 'soup', title: 'soup' })
    expect(await unmarkDayDone(WEEK, 1)).toBe(true)
    expect(await db.cookedBatches.count()).toBe(0)
    expect(await db.leftovers.count()).toBe(0)
  })
  it('unticking a recipe day is refused once a leftover of it is touched', async () => {
    await markDayDone(WEEK, 1)
    const [l] = await log({ weekStart: WEEK, weekday: 1, recipeId: 'soup', title: 'soup' })
    await ateOne(l.id)
    expect(await unmarkDayDone(WEEK, 1)).toBe(false)
    expect((await day(1)).status).toBe('cooked')
    expect(await db.cookedBatches.count()).toBe(1)
  })
  it('thawing frees days planned after the new limit', async () => {
    const [l] = await log({ splits: [{ place: 'freezer', portions: 3 }] })
    await planLeftover(WEEK, 5, l.id, 1, TODAY, 'de-DE') // Friday: fine for a frozen one
    await moveTo(l.id, 'fridge', '2026-12-15', 'de-DE') // thawed: eat by the 16th
    expect(await day(5)).toEqual({ weekday: 5, status: 'planned' })
  })
  it('closing frees a skipped day that still holds the leftover (old data)', async () => {
    const [l] = await log()
    await db.weekPlans.put({ weekStart: WEEK, days: [{ weekday: 3, leftoverId: l.id, portionsPlanned: 1, status: 'skipped' }] })
    await throwAway(l.id)
    expect(await day(3)).toEqual({ weekday: 3, status: 'planned' })
  })
  it('logs a split total above 20, and names the failing limit', async () => {
    expect(await log({ splits: [{ place: 'fridge', portions: 20 }, { place: 'freezer', portions: 5 }] })).toHaveLength(2)
    await expect(log({ splits: [{ place: 'fridge', portions: 21 }] })).rejects.toThrow('Each place')
  })
  it('setUserEatBy refuses a past date', async () => {
    const [l] = await log()
    await expect(setUserEatBy(l.id, '2026-12-13', TODAY)).rejects.toThrow('past')
  })
})
