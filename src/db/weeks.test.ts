import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, MealRotationDB } from './db'
import { logLeftovers, markDayDone, planLeftover, setBatchMultiplier, unplanLeftover } from './leftovers'
import { deleteRecipe } from './recipes'
import {
  clearHistory, confirmWeek, undoDayOutcome, copyWeek, cookedByWeekday, ensureWeek, fixDay, fixWeek, lastCookedFrom, loadWeek, markAway, moveDayToWeek, putUpcoming, releaseDay, releaseWeek, setDayOutcome,
} from './week'
import type { Recipe, WeekPlan } from './types'

const L = 'de-DE'
const NOW = new Date(2026, 11, 17, 10) // Thursday
const W0 = '2026-12-14'
const W1 = '2026-12-21'
const W2 = '2026-12-28'
const recipe = (id: string): Recipe => ({ id, title: id.toUpperCase(), steps: [], sourceType: 'manual', tags: {} })
const slotsOf = () => db.rotationSlots.toArray()
const mon = (w: { plan: WeekPlan }) => w.plan.days.find((d) => d.weekday === 1)!

beforeEach(async () => {
  await Promise.all([db.recipes, db.weekPlans, db.rotationSlots, db.settings, db.cookedBatches, db.leftovers, db.ingredientLines].map((t) => t.clear()))
  await db.recipes.bulkPut(['lasagne', 'pie', 'curry', 'a', 'b'].map(recipe))
  await db.rotationSlots.bulkPut([
    { id: 's1', weekday: 1, recipeIds: ['lasagne', 'pie', 'curry'], nextIndex: 0 },
    { id: 's2', weekday: 2, recipeIds: ['a', 'b'], nextIndex: 0 },
  ])
})

describe('Dexie v5 upgrade', () => {
  it('gives every weekPlans row a stage', async () => {
    const name = 'upgrade-test'
    const old = new Dexie(name)
    old.version(1).stores({ weekPlans: 'weekStart', recipes: 'id, title, sourceType', ingredientLines: 'id, recipeId, itemId', items: 'id, name, aisle', rotationSlots: 'id, &weekday', dayProfiles: 'weekday', suggestionFeedback: 'id, weekStart, recipeId', pantryItems: 'itemId, state', pantryScans: 'id, scannedAt', shoppingLists: 'weekStart' })
    old.version(2).stores({ settings: 'id' })
    old.version(3).stores({ linkOverrides: 'key' })
    old.version(4).stores({ cookedBatches: 'id, recipeId, cookedOn', leftovers: 'id, batchId, place, recipeId' })
    await old.table('weekPlans').bulkPut([
      { weekStart: '2026-11-30', days: [], closed: true },
      { weekStart: W0, days: [], proposal: [] },
      { weekStart: W1, days: [] },
    ])
    old.close()
    const next = new MealRotationDB(name)
    expect((await next.weekPlans.orderBy('weekStart').toArray()).map((p) => p.stage)).toEqual(['past', 'current', 'upcoming'])
    next.close()
  })
})

describe('ensureWeek rollover', () => {
  it('creates the current week with its proposal', async () => {
    const p = await ensureWeek(NOW, L)
    expect(p).toMatchObject({ weekStart: W0, stage: 'current' })
    expect(p.proposal).toEqual(p.days)
    expect(await ensureWeek(NOW, L)).toEqual(p)
  })
  it('closes last week into the past without turning planned into cooked, advances the rotation, keeps titles', async () => {
    await ensureWeek(NOW, L)
    const next = await ensureWeek(new Date(2026, 11, 22), L)
    expect(next).toMatchObject({ weekStart: W1, stage: 'current' })
    expect(next.days[0].recipeId).toBe('pie')
    const past = (await db.weekPlans.get(W0))!
    expect(past).toMatchObject({ stage: 'past', closed: true })
    expect(past.days[0]).toMatchObject({ recipeId: 'lasagne', status: 'planned', titleAtTheTime: 'LASAGNE' })
  })
  it('an unticked week stays Unconfirmed and still moves the rotation', async () => {
    await ensureWeek(NOW, L)
    const next = await ensureWeek(new Date(2026, 11, 22), L)
    expect((await db.weekPlans.get(W0))!.days[0]).toMatchObject({ status: 'planned', titleAtTheTime: 'LASAGNE' })
    expect(next.days[0].recipeId).toBe('pie')
  })
  it('a never-current upcoming row becomes No record and does not advance the rotation; fixed days of the new week survive', async () => {
    await ensureWeek(NOW, L)
    await putUpcoming(W1, [{ weekday: 3, recipeId: 'x', status: 'planned' }])
    await putUpcoming(W2, [{ weekday: 4, recipeId: 'y', status: 'planned' }])
    const cur = await ensureWeek(new Date(2026, 11, 29), L) // W0 closes, W1 never current
    expect(await db.weekPlans.get(W1)).toMatchObject({ stage: 'past', noRecord: true, closed: true })
    expect(cur.weekStart).toBe(W2)
    expect(cur.days.find((d) => d.weekday === 4)?.recipeId).toBe('y') // the fixed day, over the proposal
    expect(cur.proposal!.find((d) => d.weekday === 4)?.recipeId).toBeUndefined() // proposal stays pure
    expect(cur.days[0].recipeId).toBe('pie') // W0 served lasagne; W1 did not count
  })
  it('a current row that starts after the new current week start is re-cut into fixed days', async () => {
    await ensureWeek(NOW, L) // Monday-start current row 14 Dec, with a proposal
    await ensureWeek(NOW, 'en-US') // weeks now start on Sunday 13 Dec
    expect(await db.weekPlans.get(W0)).toBeUndefined()
    const cur = (await db.weekPlans.get('2026-12-13'))!
    expect(cur.stage).toBe('current')
    expect(cur.days.find((d) => d.weekday === 1)?.recipeId).toBe('lasagne') // kept its date as a fixed day
    expect(cur.proposal!.find((d) => d.weekday === 1)?.recipeId).toBe('lasagne')
  })
  it('a current row that starts before the new current week start closes as usual', async () => {
    await ensureWeek(NOW, 'en-US') // Sunday-start current row 13 Dec
    const cur = await ensureWeek(new Date(2026, 11, 21), L) // Monday-start: current is 21 Dec
    expect(cur.weekStart).toBe(W1)
    expect(await db.weekPlans.get('2026-12-13')).toMatchObject({ stage: 'past', closed: true })
  })
  it('re-cuts upcoming fixed days when the week start changes', async () => {
    await ensureWeek(NOW, L)
    await putUpcoming(W1, [{ weekday: 7, recipeId: 'x', status: 'planned' }]) // Sunday 27 Dec
    await ensureWeek(NOW, 'en-US') // weeks now start on Sunday
    expect(await db.weekPlans.get(W1)).toBeUndefined()
    expect((await db.weekPlans.get('2026-12-27'))?.days).toEqual([{ weekday: 7, recipeId: 'x', status: 'planned' }])
  })
})

describe('upcoming weeks: forecast, fix, release', () => {
  it('computes next week from the rotation without storing it', async () => {
    const w = await loadWeek(W1, NOW, L)
    expect(w.stage).toBe('upcoming')
    expect(mon(w)).toMatchObject({ recipeId: 'pie', origin: 'forecast' })
    expect(await db.weekPlans.get(W1)).toBeUndefined()
    expect(mon(await loadWeek(W2, NOW, L)).recipeId).toBe('curry')
  })
  it('fixes and releases a day; fixed days stay while the rotation changes', async () => {
    await fixDay(W1, 1, NOW, L)
    expect((await db.weekPlans.get(W1))?.days).toEqual([{ weekday: 1, recipeId: 'pie', status: 'planned' }])
    await db.rotationSlots.put({ id: 's1', weekday: 1, recipeIds: ['lasagne', 'soup', 'pie'], nextIndex: 0 })
    expect(mon(await loadWeek(W1, NOW, L))).toMatchObject({ recipeId: 'pie', origin: 'fixed' })
    expect(mon(await loadWeek(W2, NOW, L))).toMatchObject({ recipeId: 'soup', origin: 'forecast' })
    await releaseDay(W1, 1, NOW, L)
    expect(await db.weekPlans.get(W1)).toBeUndefined() // an empty row goes
    expect(mon(await loadWeek(W1, NOW, L)).recipeId).toBe('soup')
  })
  it('fixWeek stores seven days, releaseWeek deletes the row; the current week is ignored', async () => {
    await fixWeek(W1, NOW, L)
    expect((await db.weekPlans.get(W1))?.days).toHaveLength(7)
    await releaseWeek(W1, NOW, L)
    expect(await db.weekPlans.get(W1)).toBeUndefined()
    await fixWeek(W0, NOW, L)
    expect((await db.weekPlans.get(W0))?.stage).toBe('current')
  })
  it('putUpcoming does not touch a current row', async () => {
    await ensureWeek(NOW, L)
    await putUpcoming(W0, [])
    expect(await db.weekPlans.get(W0)).toBeDefined()
  })
})

describe('markAway', () => {
  it('feature spec §5 table: marking next Monday away shifts the rest', async () => {
    expect(await markAway('2026-12-21', '2026-12-21', NOW, L)).toBe(1)
    expect(mon(await loadWeek(W1, NOW, L))).toMatchObject({ status: 'skipped', recipeId: 'pie', origin: 'fixed' })
    expect(mon(await loadWeek(W2, NOW, L)).recipeId).toBe('pie')
    expect(mon(await loadWeek('2027-01-04', NOW, L)).recipeId).toBe('curry')
  })
  it('skips today on in the current week, ignores past days and dates beyond the horizon', async () => {
    const n = await markAway('2026-12-10', '2026-12-18', NOW, L) // Thu 17 and Fri 18 count
    expect(n).toBe(2)
    const cur = (await db.weekPlans.get(W0))!
    expect(cur.days.filter((d) => d.status === 'skipped').map((d) => d.weekday)).toEqual([4, 5])
    expect(await markAway('2027-12-20', '2027-12-21', NOW, L)).toBe(2) // no horizon limit: a year ahead works
    expect((await db.weekPlans.get('2027-12-20'))?.days.map((d) => d.status)).toEqual(['skipped', 'skipped'])
  })
})

describe('moveDayToWeek and copyWeek', () => {
  it('swaps across weeks and fixes both days', async () => {
    await moveDayToWeek({ weekStart: W1, weekday: 1 }, { weekStart: W2, weekday: 1 }, NOW, L)
    expect(mon(await loadWeek(W1, NOW, L))).toMatchObject({ recipeId: 'curry', origin: 'fixed' })
    expect(mon(await loadWeek(W2, NOW, L))).toMatchObject({ recipeId: 'pie', origin: 'fixed' })
  })
  it('a free day takes the card; the current week and an upcoming week can swap', async () => {
    await moveDayToWeek({ weekStart: W1, weekday: 1 }, { weekStart: W1, weekday: 6 }, NOW, L)
    const w = await loadWeek(W1, NOW, L)
    expect(w.plan.days.find((d) => d.weekday === 6)?.recipeId).toBe('pie')
    expect(mon(w).recipeId).toBeUndefined()
    await moveDayToWeek({ weekStart: W0, weekday: 2 }, { weekStart: W1, weekday: 2 }, NOW, L)
    expect((await db.weekPlans.get(W0))!.days.find((d) => d.weekday === 2)?.recipeId).toBe('b') // b was Tuesday W1's forecast
  })
  it('refuses past weeks and cooked days', async () => {
    await ensureWeek(NOW, L)
    await db.weekPlans.put({ weekStart: '2026-12-07', days: [{ weekday: 1, recipeId: 'x', status: 'planned' }], stage: 'past', closed: true })
    await expect(moveDayToWeek({ weekStart: '2026-12-07', weekday: 1 }, { weekStart: W1, weekday: 1 }, NOW, L)).rejects.toThrow('read-only')
    await markDayDone(W0, 1)
    await expect(moveDayToWeek({ weekStart: W0, weekday: 1 }, { weekStart: W1, weekday: 1 }, NOW, L)).rejects.toThrow('cooked')
  })
  it('refuses a leftover that is too late for its new date', async () => {
    await ensureWeek(NOW, L)
    const [lo] = await logLeftovers({ recipeId: 'a', title: 'A', cookedOn: '2026-12-16', splits: [{ place: 'fridge', portions: 2 }] }, '2026-12-17')
    await planLeftover(W0, 5, lo.id, 1, '2026-12-17', L)
    await expect(moveDayToWeek({ weekStart: W0, weekday: 5 }, { weekStart: W2, weekday: 5 }, NOW, L)).rejects.toThrow('Too late')
  })
  it('copies recipes that still exist as fixed days, without skipped days, leftovers and deleted recipes', async () => {
    await db.weekPlans.put({
      weekStart: '2026-12-07', stage: 'past', closed: true,
      days: [
        { weekday: 1, recipeId: 'pie', status: 'cooked' }, { weekday: 2, recipeId: 'gone', status: 'planned' }, { weekday: 3, recipeId: 'a', status: 'skipped' },
        { weekday: 4, leftoverId: 'l', status: 'planned' }, { weekday: 5, recipeId: 'b', status: 'notCooked' },
      ],
    })
    await copyWeek('2026-12-07', W2, NOW, L)
    expect((await db.weekPlans.get(W2))?.days).toEqual([{ weekday: 1, recipeId: 'pie', status: 'planned' }, { weekday: 5, recipeId: 'b', status: 'planned' }])
    await expect(copyWeek(W1, W0, NOW, L)).rejects.toThrow('upcoming')
  })
})

describe('outcomes and history', () => {
  const past = async (extra: Partial<WeekPlan> = {}) => {
    await db.weekPlans.put({
      weekStart: '2026-12-07', stage: 'past', closed: true, days: [{ weekday: 1, recipeId: 'lasagne', status: 'planned', titleAtTheTime: 'LASAGNE' }, { weekday: 2, recipeId: 'a', status: 'planned' }], ...extra,
    })
  }
  beforeEach(async () => {
    // state after last week closed: Monday and Tuesday both advanced
    await db.rotationSlots.bulkPut([
      { id: 's1', weekday: 1, recipeIds: ['lasagne', 'pie', 'curry'], nextIndex: 1 },
      { id: 's2', weekday: 2, recipeIds: ['a', 'b'], nextIndex: 1 },
    ])
    await ensureWeek(NOW, L)
  })
  it('not cooked puts the recipe back at the front of its weekday; cooked again skips that turn', async () => {
    await past({ days: [{ weekday: 1, recipeId: 'lasagne', status: 'cooked' }] })
    await setDayOutcome('2026-12-07', 1, 'notCooked', NOW, L)
    let p = (await db.weekPlans.get('2026-12-07'))!
    expect(p.days[0].status).toBe('notCooked')
    expect(p.reviewedOn).toBe('2026-12-17')
    expect((await slotsOf()).find((s) => s.weekday === 1)).toMatchObject({ nextIndex: 0 })
    await setDayOutcome('2026-12-07', 1, 'cooked', NOW, L)
    expect((await slotsOf()).find((s) => s.weekday === 1)!.nextIndex).toBe(1) // lasagne skipped its turn again, normalised past it
    p = (await db.weekPlans.get('2026-12-07'))!
    expect(p.days[0].status).toBe('cooked')
  })
  it('something else keeps the planned recipe and stores what was cooked', async () => {
    await past({ days: [{ weekday: 2, recipeId: 'a', status: 'cooked' }] })
    await setDayOutcome('2026-12-07', 2, { other: { title: 'Omelette' } }, NOW, L)
    expect((await db.weekPlans.get('2026-12-07'))!.days[0]).toMatchObject({ recipeId: 'a', status: 'other', cookedInstead: { title: 'Omelette' } })
    expect((await slotsOf()).find((s) => s.weekday === 2)!.nextIndex).toBe(0)
    await setDayOutcome('2026-12-07', 2, 'planned', NOW, L)
    expect((await db.weekPlans.get('2026-12-07'))!.days[0].cookedInstead).toBeUndefined()
  })
  it('correcting an unconfirmed day to not cooked requeues the recipe; the current week is not rearranged; confirming changes nothing', async () => {
    await db.rotationSlots.put({ id: 's1', weekday: 1, recipeIds: ['lasagne', 'pie', 'curry'], nextIndex: 0 })
    await db.weekPlans.clear()
    await ensureWeek(new Date(2026, 11, 17), L)
    await ensureWeek(new Date(2026, 11, 22), L) // W0 closed unticked: lasagne served, pointer on pie
    const cur = (await db.weekPlans.get(W1))!
    expect((await slotsOf()).find((s) => s.weekday === 1)!.nextIndex).toBe(1)
    await setDayOutcome(W0, 1, 'notCooked', new Date(2026, 11, 22), L)
    expect((await slotsOf()).find((s) => s.weekday === 1)!.nextIndex).toBe(0) // lasagne at the front again
    expect(await db.weekPlans.get(W1)).toEqual(cur)
    await setDayOutcome(W0, 1, 'planned', new Date(2026, 11, 22), L)
    expect((await slotsOf()).find((s) => s.weekday === 1)!.nextIndex).toBe(1)
    await confirmWeek(W0, new Date(2026, 11, 22))
    expect((await slotsOf()).find((s) => s.weekday === 1)!.nextIndex).toBe(1)
    expect(await db.weekPlans.get(W1)).toEqual(cur)
  })
  it('undo restores the slots (with servedOutOfTurn) and reviewedOn exactly', async () => {
    await db.rotationSlots.put({ id: 's1', weekday: 1, recipeIds: ['lasagne', 'pie', 'curry'], nextIndex: 1, servedOutOfTurn: ['curry'] })
    await past({ days: [{ weekday: 1, recipeId: 'lasagne', status: 'cooked' }, { weekday: 2, recipeId: 'a', status: 'planned' }] })
    const before = await slotsOf()
    const snap = await setDayOutcome('2026-12-07', 1, 'notCooked', NOW, L)
    expect(await slotsOf()).not.toEqual(before)
    await undoDayOutcome('2026-12-07', 1, 'cooked', snap, NOW, L)
    expect(await slotsOf()).toEqual(before)
    const p = (await db.weekPlans.get('2026-12-07'))!
    expect(p.days[0].status).toBe('cooked')
    expect(p.reviewedOn).toBeUndefined()
  })
  it('reviewedOn is set only when no unconfirmed day is left', async () => {
    await past({ days: [{ weekday: 1, recipeId: 'lasagne', status: 'planned' }, { weekday: 2, recipeId: 'a', status: 'planned' }] })
    await setDayOutcome('2026-12-07', 1, 'cooked', NOW, L)
    expect((await db.weekPlans.get('2026-12-07'))!.reviewedOn).toBeUndefined()
    await setDayOutcome('2026-12-07', 2, 'notCooked', NOW, L)
    expect((await db.weekPlans.get('2026-12-07'))!.reviewedOn).toBe('2026-12-17')
  })
  it('clearHistory keeps the batch of a closed leftover that a current day still holds', async () => {
    const [lo] = await logLeftovers({ recipeId: 'b', title: 'B', cookedOn: '2026-12-05', splits: [{ place: 'freezer', portions: 1 }] }, '2026-12-07')
    const cur = (await db.weekPlans.get(W0))!
    await db.weekPlans.put({ ...cur, days: cur.days.map((d) => (d.weekday === 3 ? { weekday: 3, leftoverId: lo.id, portionsPlanned: 1, status: 'planned' as const } : d)) })
    await markDayDone(W0, 3) // ticked eaten: the leftover closes
    await clearHistory(NOW, L)
    expect(await db.leftovers.get(lo.id)).toBeDefined()
    expect(await db.cookedBatches.get(lo.batchId)).toBeDefined()
  })
  it('markAway refuses an end date more than 10 years away', async () => {
    await expect(markAway('2026-12-20', '9999-12-31', NOW, L)).rejects.toThrow('10 years')
  })
  it('refuses a week older than 4 weeks, an upcoming week and a day still ahead', async () => {
    await past({ weekStart: '2026-11-09' })
    await expect(setDayOutcome('2026-11-09', 1, 'cooked', NOW, L)).rejects.toThrow('too old')
    await expect(setDayOutcome(W1, 1, 'cooked', NOW, L)).rejects.toThrow()
    await expect(setDayOutcome(W0, 5, 'cooked', NOW, L)).rejects.toThrow('ahead')
    await setDayOutcome(W0, 1, 'notCooked', NOW, L) // a current-week day up to today works; the rotation waits for closeWeek
    expect((await slotsOf()).find((s) => s.weekday === 1)!.nextIndex).toBe(1)
  })
  it('confirmWeek only sets reviewedOn: no row is rewritten and a planned leftover is not eaten', async () => {
    const [lo] = await logLeftovers({ recipeId: 'b', title: 'B', cookedOn: '2026-12-05', splits: [{ place: 'freezer', portions: 3 }] }, '2026-12-07')
    await past({ days: [{ weekday: 1, recipeId: 'lasagne', status: 'planned' }, { weekday: 2, leftoverId: lo.id, portionsPlanned: 2, status: 'planned' }, { weekday: 3, recipeId: 'a', status: 'skipped' }] })
    const slots = await slotsOf()
    await confirmWeek('2026-12-07', NOW)
    const p = (await db.weekPlans.get('2026-12-07'))!
    expect(p.days.map((d) => d.status)).toEqual(['planned', 'planned', 'skipped'])
    expect(p.reviewedOn).toBe('2026-12-17')
    expect((await db.leftovers.get(lo.id))!.portionsLeft).toBe(3)
    expect(await slotsOf()).toEqual(slots)
  })
  it('a day of the current week that is over counts as cooked until it is set to not cooked', async () => {
    const monday = async () => cookedByWeekday(await db.weekPlans.toArray(), NOW, L)
    const day = (await db.weekPlans.get(W0))!.days.find((d) => d.weekday === 1)!
    expect(day.status).toBe('planned')
    expect((await monday())[`${day.recipeId}:1`]).toBe(1)
    await setDayOutcome(W0, 1, 'notCooked', NOW, L)
    expect((await monday())[`${day.recipeId}:1`]).toBeUndefined()
  })
  it('a leftover day corrected in a past week gives back the portions (markDayDone / unmarkDayDone work on past weeks)', async () => {
    const [lo] = await logLeftovers({ recipeId: 'b', title: 'B', cookedOn: '2026-12-05', splits: [{ place: 'freezer', portions: 3 }] }, '2026-12-07')
    await past({ days: [{ weekday: 2, leftoverId: lo.id, portionsPlanned: 2, status: 'planned' }] })
    await markDayDone('2026-12-07', 2)
    expect((await db.leftovers.get(lo.id))!.portionsLeft).toBe(1)
    await setDayOutcome('2026-12-07', 2, 'notCooked', NOW, L)
    expect((await db.leftovers.get(lo.id))!.portionsLeft).toBe(3)
    expect((await db.weekPlans.get('2026-12-07'))!.days[0].status).toBe('notCooked')
  })
  it('lastCookedFrom and cookedByWeekday follow the served rules', async () => {
    const plans: WeekPlan[] = [
      { weekStart: '2026-12-07', days: [{ weekday: 1, recipeId: 'a', status: 'planned' }, { weekday: 2, recipeId: 'b', status: 'notCooked' }, { weekday: 3, recipeId: 'c', status: 'other', cookedInstead: { recipeId: 'd', title: 'D' } }, { weekday: 4, recipeId: 'e', status: 'skipped' }] },
      { weekStart: W0, days: [{ weekday: 1, recipeId: 'a', status: 'cooked' }, { weekday: 5, recipeId: 'f', status: 'planned' }] },
    ]
    const last = lastCookedFrom(plans, NOW, L, [{ id: 'x', recipeId: 'g', title: 'G', cookedOn: '2026-12-16', portionsCooked: 2 }, { id: 'y', recipeId: 'h', title: 'H', cookedOn: '2026-12-16', portionsCooked: 2, weekStart: W0, weekday: 3 }])
    expect(last.a).toBe(new Date(2026, 11, 14, 12).getTime()) // the cooked Monday, newer than the assumed one of last week
    expect(last.d).toBe(new Date(2026, 11, 9, 12).getTime())
    expect(last.g).toBe(new Date(2026, 11, 16, 12).getTime())
    expect([last.b, last.c, last.e, last.f, last.h]).toEqual([undefined, undefined, undefined, undefined, undefined])
    expect(cookedByWeekday(plans, NOW, L)).toEqual({ 'a:1': 2, 'd:3': 1 }) // last week's planned Monday counts
  })
  it('clearHistory deletes past weeks and unused old batches, and keeps the current week and open leftovers', async () => {
    await past()
    const [keep] = await logLeftovers({ recipeId: 'a', title: 'A', cookedOn: '2026-12-12', splits: [{ place: 'freezer', portions: 2 }] }, '2026-12-13')
    await db.cookedBatches.add({ id: 'old', recipeId: 'b', title: 'B', cookedOn: '2026-12-01', portionsCooked: 2 })
    await clearHistory(NOW, L)
    expect(await db.weekPlans.get('2026-12-07')).toBeUndefined()
    expect(await db.weekPlans.get(W0)).toBeDefined()
    expect(await db.cookedBatches.get('old')).toBeUndefined()
    expect(await db.cookedBatches.get(keep.batchId)).toBeDefined()
  })
})

describe('dates of an old row after a week-start change', () => {
  it('derive from the row, not from the locale', async () => {
    const { dateOfDay } = await import('../domain/weeks')
    expect(dateOfDay('2026-12-13', 1, 'de-DE')).toBe('2026-12-14') // a row that started on Sunday
    expect(dateOfDay('2026-12-13', 7, 'de-DE')).toBe('2026-12-13')
    expect(dateOfDay(W0, 7, 'en-US')).toBe('2026-12-20') // a Monday row
  })
})

describe('leftovers and recipes across weeks', () => {
  it('plans a leftover on an upcoming week as a fixed day, and unplanning releases it', async () => {
    await ensureWeek(NOW, L)
    const [lo] = await logLeftovers({ recipeId: 'a', title: 'A', cookedOn: '2026-12-17', splits: [{ place: 'freezer', portions: 3 }] }, '2026-12-17')
    await planLeftover(W1, 2, lo.id, 2, '2026-12-17', L) // a forecast day (recipe b): the leftover takes it
    expect((await db.weekPlans.get(W1))?.days).toEqual([{ weekday: 2, leftoverId: lo.id, portionsPlanned: 2, status: 'planned' }])
    expect((await loadWeek(W1, NOW, L)).plan.days.find((d) => d.weekday === 2)).toMatchObject({ leftoverId: lo.id, origin: 'fixed' })
    await expect(planLeftover(W2, 2, lo.id, 1, '2026-12-17', L)).rejects.toThrow('Already planned')
    await unplanLeftover(W1, 2)
    expect(await db.weekPlans.get(W1)).toBeUndefined()
  })
  it('a fixed day cannot be taken twice', async () => {
    await ensureWeek(NOW, L)
    await fixDay(W1, 2, NOW, L)
    const [lo] = await logLeftovers({ recipeId: 'a', title: 'A', cookedOn: '2026-12-17', splits: [{ place: 'freezer', portions: 3 }] }, '2026-12-17')
    await expect(planLeftover(W1, 2, lo.id, 1, '2026-12-17', L)).rejects.toThrow('taken')
  })
  it('sets a batch multiplier on a forecast day, which then becomes fixed', async () => {
    await ensureWeek(NOW, L)
    await setBatchMultiplier(W1, 1, 2, '2026-12-17', L)
    expect((await db.weekPlans.get(W1))?.days).toEqual([{ weekday: 1, recipeId: 'pie', status: 'planned', batchMultiplier: 2 }])
  })
  it('deleteRecipe: past and earlier current days keep the title, upcoming fixed days become free', async () => {
    await ensureWeek(NOW, L)
    await db.weekPlans.put({ weekStart: '2026-12-07', stage: 'past', closed: true, days: [{ weekday: 1, recipeId: 'lasagne', status: 'cooked' }] })
    await putUpcoming(W1, [{ weekday: 1, recipeId: 'lasagne', status: 'planned' }])
    await deleteRecipe('lasagne', '2026-12-17', L)
    expect((await db.weekPlans.get('2026-12-07'))!.days[0]).toMatchObject({ recipeId: 'lasagne', titleAtTheTime: 'LASAGNE' })
    expect((await db.weekPlans.get(W0))!.days[0]).toMatchObject({ recipeId: 'lasagne', titleAtTheTime: 'LASAGNE' }) // Monday is before today
    expect(await db.weekPlans.get(W1)).toBeUndefined()
    expect(mon(await loadWeek(W1, NOW, L)).recipeId).toBe('pie')
  })
})
