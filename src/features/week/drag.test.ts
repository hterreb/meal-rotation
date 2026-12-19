import { describe, expect, it } from 'vitest'
import type { Leftover, RotationSlot, WeekPlan } from '../../db/types'
import { applyAction, describeAction, lateLeftover, resolveDrop, shuffleTarget, type Board, type DropCtx } from './drag'

const slot = (weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7, recipeIds: string[]): RotationSlot => ({ id: `s${weekday}`, weekday, recipeIds, nextIndex: 0 })
const plan: WeekPlan = {
  weekStart: '2026-12-14',
  days: [
    { weekday: 1, recipeId: 'a', status: 'planned' },
    { weekday: 2, status: 'planned' },
    { weekday: 3, recipeId: 'c', status: 'planned' },
    { weekday: 4, status: 'planned' },
    { weekday: 5, status: 'planned' },
    { weekday: 6, status: 'planned' },
    { weekday: 7, status: 'planned' },
  ],
}
const board: Board = { plan, slots: [slot(1, ['a', 'b', 'c']), slot(2, ['d'])] }
const day = (w: number) => plan.days.find((d) => d.weekday === w)!

describe('resolveDrop: This week', () => {
  it('tray card on a day replaces its recipe', () => {
    const a = resolveDrop(board, { kind: 'tray', recipeId: 'x' }, { kind: 'day', weekday: 3 })!
    expect(a).toEqual({ type: 'place', weekday: 3, recipeId: 'x' })
    expect(day(3).recipeId).toBe('c')
    expect(applyAction(board, a).plan.days.find((d) => d.weekday === 3)?.recipeId).toBe('x')
  })
  it('day card on another day swaps; on a free day it moves', () => {
    const swap = resolveDrop(board, { kind: 'day', weekday: 1, recipeId: 'a' }, { kind: 'day', weekday: 3 })!
    const after = applyAction(board, swap).plan
    expect(after.days.find((d) => d.weekday === 1)?.recipeId).toBe('c')
    expect(after.days.find((d) => d.weekday === 3)?.recipeId).toBe('a')
    const move = resolveDrop(board, { kind: 'day', weekday: 1, recipeId: 'a' }, { kind: 'day', weekday: 2 })!
    expect(move).toMatchObject({ type: 'swap', toFree: true })
    const m = applyAction(board, move).plan
    expect(m.days.find((d) => d.weekday === 1)?.recipeId).toBeUndefined()
    expect(m.days.find((d) => d.weekday === 2)?.recipeId).toBe('a')
  })
  it('day card on the Skip zone skips and keeps the rotation untouched', () => {
    const a = resolveDrop(board, { kind: 'day', weekday: 1, recipeId: 'a' }, { kind: 'zone' })!
    const after = applyAction(board, a)
    expect(after.plan.days[0].status).toBe('skipped')
    expect(after.slots).toBe(board.slots)
  })
  it('a drop outside or on itself changes nothing', () => {
    expect(resolveDrop(board, { kind: 'day', weekday: 1, recipeId: 'a' }, null)).toBeNull()
    expect(resolveDrop(board, { kind: 'day', weekday: 1, recipeId: 'a' }, { kind: 'day', weekday: 1 })).toBeNull()
  })
})

describe('resolveDrop: Rotation', () => {
  it('tray card adds to a weekday, once', () => {
    const a = resolveDrop(board, { kind: 'tray', recipeId: 'x' }, { kind: 'rotDay', weekday: 2 })!
    expect(applyAction(board, a).slots.find((s) => s.weekday === 2)?.recipeIds).toEqual(['d', 'x'])
    expect(resolveDrop(board, { kind: 'tray', recipeId: 'a' }, { kind: 'rotDay', weekday: 1 })).toBeNull()
    expect(applyAction(board, a).plan).toBe(board.plan)
  })
  it('tray card dropped on a card is inserted there', () => {
    const a = resolveDrop(board, { kind: 'tray', recipeId: 'x' }, { kind: 'rot', weekday: 1, recipeId: 'b' })!
    expect(applyAction(board, a).slots.find((s) => s.weekday === 1)?.recipeIds).toEqual(['a', 'x', 'b', 'c'])
  })
  it('reorders within a weekday', () => {
    const a = resolveDrop(board, { kind: 'rot', weekday: 1, recipeId: 'a' }, { kind: 'rot', weekday: 1, recipeId: 'c' })!
    expect(applyAction(board, a).slots.find((s) => s.weekday === 1)?.recipeIds).toEqual(['b', 'c', 'a'])
    expect(resolveDrop(board, { kind: 'rot', weekday: 1, recipeId: 'a' }, { kind: 'rot', weekday: 1, recipeId: 'a' })).toBeNull()
  })
  it('moves between weekdays and removes on the zone', () => {
    const m = resolveDrop(board, { kind: 'rot', weekday: 1, recipeId: 'b' }, { kind: 'rotDay', weekday: 2 })!
    const s = applyAction(board, m).slots
    expect(s.find((x) => x.weekday === 1)?.recipeIds).toEqual(['a', 'c'])
    expect(s.find((x) => x.weekday === 2)?.recipeIds).toEqual(['d', 'b'])
    const r = resolveDrop(board, { kind: 'rot', weekday: 1, recipeId: 'b' }, { kind: 'zone' })!
    expect(applyAction(board, r).slots.find((x) => x.weekday === 1)?.recipeIds).toEqual(['a', 'c'])
  })
})

describe('shuffleTarget', () => {
  it('goes to the next recipe in the weekday list, wrapping', () => {
    expect(shuffleTarget(board.slots, 1, 'a')).toBe('b')
    expect(shuffleTarget(board.slots, 1, 'c')).toBe('a')
  })
  it('has no target for a list of one or none', () => {
    expect(shuffleTarget(board.slots, 2, 'd')).toBeUndefined()
    expect(shuffleTarget(board.slots, 5, undefined)).toBeUndefined()
  })
})

// 2026-12-14 is a Monday: weekday 1 = Dec 14 ... weekday 7 = Dec 20. Today is Tuesday Dec 15.
const lo = (id: string, over: Partial<Leftover> = {}): Leftover => ({
  id, batchId: 'b', title: id, place: 'fridge', portionsLeft: 3, cookedOn: '2026-12-14', storedOn: '2026-12-14',
  eatBy: '2026-12-17', guidanceEatBy: '2026-12-17', eatByOrigin: 'guidance', ...over,
})
const ctx: DropCtx = {
  leftovers: new Map([lo('soup'), lo('stew', { place: 'freezer', eatBy: undefined, guidanceEatBy: undefined })].map((l) => [l.id, l])),
  today: '2026-12-15',
  dateOf: (w) => `2026-12-${13 + w}`,
}

describe('resolveDrop: done days', () => {
  const doneBoard: Board = { ...board, plan: { ...plan, days: plan.days.map((d) => (d.weekday === 1 ? { ...d, status: 'cooked' as const } : d)) } }
  it('a done day is not dragged, skipped or swapped', () => {
    expect(resolveDrop(doneBoard, { kind: 'day', weekday: 1, recipeId: 'a' }, { kind: 'zone' })).toBeNull()
    expect(resolveDrop(doneBoard, { kind: 'day', weekday: 1, recipeId: 'a' }, { kind: 'day', weekday: 2 })).toBeNull()
  })
  it('a done day is not a drop target', () => {
    expect(resolveDrop(doneBoard, { kind: 'tray', recipeId: 'x' }, { kind: 'day', weekday: 1 })).toBeNull()
    expect(resolveDrop(doneBoard, { kind: 'day', weekday: 3, recipeId: 'c' }, { kind: 'day', weekday: 1 })).toBeNull()
    expect(resolveDrop(doneBoard, { kind: 'tray', recipeId: 'x' }, { kind: 'day', weekday: 3 })).not.toBeNull()
  })
})

describe('resolveDrop: leftovers', () => {
  it('tray leftover on a day up to its eat-by date plans all remaining portions', () => {
    const a = resolveDrop(board, { kind: 'leftover', leftoverId: 'soup' }, { kind: 'day', weekday: 4 }, ctx)!
    expect(a).toEqual({ type: 'planLeftover', weekday: 4, leftoverId: 'soup', portions: 3 })
    const d = applyAction(board, a).plan.days.find((x) => x.weekday === 4)!
    expect(d).toEqual({ weekday: 4, leftoverId: 'soup', portionsPlanned: 3, status: 'planned' })
    expect(d.recipeId).toBeUndefined()
    expect(describeAction(a, () => '', (w) => `d${w}`, () => 'Soup')).toEqual({ key: 'week.moved.place', params: { recipe: 'Soup', day: 'd4' } })
  })
  it('replaces a recipe on the day it lands on', () => {
    const a = resolveDrop(board, { kind: 'leftover', leftoverId: 'soup' }, { kind: 'day', weekday: 3 }, ctx)!
    expect(applyAction(board, a).plan.days.find((x) => x.weekday === 3)?.recipeId).toBeUndefined()
  })
  it('a day after the eat-by date refuses the drop and names the leftover', () => {
    const over = { kind: 'day', weekday: 5 } as const
    const active = { kind: 'leftover', leftoverId: 'soup' } as const
    expect(resolveDrop(board, active, over, ctx)).toBeNull()
    expect(lateLeftover(board, active, over, ctx)?.id).toBe('soup')
    expect(lateLeftover(board, active, { kind: 'day', weekday: 4 }, ctx)).toBeUndefined()
  })
  it('a past day refuses without a late message; a frozen leftover goes on any later day', () => {
    const past = { kind: 'day', weekday: 1 } as const
    expect(resolveDrop(board, { kind: 'leftover', leftoverId: 'soup' }, past, ctx)).toBeNull()
    expect(lateLeftover(board, { kind: 'leftover', leftoverId: 'soup' }, past, ctx)).toBeUndefined()
    expect(resolveDrop(board, { kind: 'leftover', leftoverId: 'stew' }, { kind: 'day', weekday: 7 }, ctx)).toMatchObject({ type: 'planLeftover', weekday: 7 })
  })
  it('a leftover cannot go to Rotation or the Skip zone', () => {
    expect(resolveDrop(board, { kind: 'leftover', leftoverId: 'soup' }, { kind: 'rotDay', weekday: 2 }, ctx)).toBeNull()
    expect(resolveDrop(board, { kind: 'leftover', leftoverId: 'soup' }, { kind: 'zone' }, ctx)).toBeNull()
  })
})

describe('resolveDrop: leftover day cards', () => {
  const lb: Board = {
    ...board,
    plan: { ...plan, days: plan.days.map((d) => (d.weekday === 2 ? { weekday: 2, leftoverId: 'soup', portionsPlanned: 3, status: 'planned' as const } : d)) },
  }
  it('a swap carries the leftoverId', () => {
    const a = resolveDrop(lb, { kind: 'day', weekday: 2, recipeId: '', leftoverId: 'soup' }, { kind: 'day', weekday: 4 }, ctx)!
    expect(a).toEqual({ type: 'swap', a: 2, b: 4, recipeId: '', toFree: true, leftoverId: 'soup' })
    const after = applyAction(lb, a).plan
    expect(after.days.find((d) => d.weekday === 4)).toMatchObject({ leftoverId: 'soup', portionsPlanned: 3 })
    expect(after.days.find((d) => d.weekday === 2)?.leftoverId).toBeUndefined()
    expect(describeAction(a, () => '', (w) => `d${w}`, () => 'Soup').params.recipe).toBe('Soup')
  })
  it('a swap that puts it after its eat-by date is refused, also when the other card is the leftover', () => {
    expect(resolveDrop(lb, { kind: 'day', weekday: 2, recipeId: '', leftoverId: 'soup' }, { kind: 'day', weekday: 6 }, ctx)).toBeNull()
    expect(lateLeftover(lb, { kind: 'day', weekday: 2, recipeId: '', leftoverId: 'soup' }, { kind: 'day', weekday: 6 }, ctx)?.id).toBe('soup')
    // the recipe on Saturday dragged onto the leftover (Tuesday) would send the leftover to Saturday, after its eat-by date
    const w: Board = { ...lb, plan: { ...lb.plan, days: lb.plan.days.map((d) => (d.weekday === 6 ? { weekday: 6 as const, recipeId: 'c', status: 'planned' as const } : d)) } }
    expect(resolveDrop(w, { kind: 'day', weekday: 6, recipeId: 'c' }, { kind: 'day', weekday: 2 }, ctx)).toBeNull()
    expect(lateLeftover(w, { kind: 'day', weekday: 6, recipeId: 'c' }, { kind: 'day', weekday: 2 }, ctx)?.id).toBe('soup')
  })
  it('a recipe swap without a leftover on either day is not affected by the context', () => {
    expect(resolveDrop(board, { kind: 'day', weekday: 1, recipeId: 'a' }, { kind: 'day', weekday: 3 }, ctx)).toMatchObject({ type: 'swap' })
  })
})
