import { describe, expect, it } from 'vitest'
import type { RotationSlot, WeekPlan } from '../../db/types'
import { applyAction, resolveDrop, shuffleTarget, type Board } from './drag'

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
