import { describe, expect, it } from 'vitest'
import type { RotationSlot, Weekday } from '../db/types'
import {
  addRecipe, closeWeek, moveToWeekday, nextRecipeId, placeRecipe, proposeWeek, removeRecipe,
  reorderRecipe, skipDay, swapDays, unskipDay, weekStartFor, firstWeekday, addDays, WEEKDAYS,
} from './rotation'

const slot = (weekday: Weekday, recipeIds: string[], nextIndex = 0): RotationSlot => ({
  id: `s${weekday}`, weekday, recipeIds, nextIndex,
})
const day = (slots: RotationSlot[], w: Weekday) => slots.find((s) => s.weekday === w)!

describe('week start', () => {
  it('follows the locale first day', () => {
    // 2026-12-18 is a Friday
    const fri = new Date(2026, 11, 18)
    expect(weekStartFor(fri, 'de-DE')).toBe('2026-12-14')
    expect(weekStartFor(fri, 'en-US')).toBe('2026-12-13')
    expect(firstWeekday('de-DE')).toBe(1)
  })
  it('falls back to Monday for a bad locale', () => {
    expect(firstWeekday('not a locale!!')).toBe(1)
  })
  it('handles a month boundary and addDays', () => {
    expect(weekStartFor(new Date(2026, 2, 1), 'de-DE')).toBe('2026-02-23')
    expect(addDays('2026-12-28', 5)).toBe('2027-01-02')
  })
})

describe('proposeWeek', () => {
  it('proposes the next recipe per weekday and leaves empty weekdays free', () => {
    const slots = [slot(1, ['a', 'b'], 1), slot(3, ['c']), slot(5, [])]
    const plan = proposeWeek(slots, '2026-12-14')
    expect(plan.days.find((d) => d.weekday === 1)?.recipeId).toBe('b')
    expect(plan.days.find((d) => d.weekday === 3)?.recipeId).toBe('c')
    expect(plan.days.find((d) => d.weekday === 5)?.recipeId).toBeUndefined()
    expect(plan.days).toHaveLength(7)
  })
})

describe('rotation edits', () => {
  it('adds to a new and an existing weekday, no duplicates, immutable', () => {
    const base = [slot(1, ['a'])]
    const out = addRecipe(addRecipe(base, 1, 'b'), 2, 'c')
    expect(day(out, 1).recipeIds).toEqual(['a', 'b'])
    expect(day(out, 2).recipeIds).toEqual(['c'])
    expect(addRecipe(out, 1, 'a')).toEqual(out)
    expect(base[0].recipeIds).toEqual(['a'])
  })
  it('keeps the next pointer on the same recipe when inserting before it', () => {
    const out = addRecipe([slot(1, ['a', 'b', 'c'], 2)], 1, 'x', 0)
    expect(nextRecipeId(day(out, 1))).toBe('c')
  })
  it('removing the next recipe hands over to the one after it (wraps)', () => {
    expect(nextRecipeId(day(removeRecipe([slot(1, ['a', 'b', 'c'], 1)], 1, 'b'), 1))).toBe('c')
    expect(nextRecipeId(day(removeRecipe([slot(1, ['a', 'b', 'c'], 2)], 1, 'c'), 1))).toBe('a')
  })
  it('removing an earlier recipe keeps the same next recipe', () => {
    expect(nextRecipeId(day(removeRecipe([slot(1, ['a', 'b', 'c'], 2)], 1, 'a'), 1))).toBe('c')
  })
  it('removing the last recipe leaves an empty, safe slot', () => {
    const s = day(removeRecipe([slot(1, ['a'])], 1, 'a'), 1)
    expect(s.recipeIds).toEqual([])
    expect(nextRecipeId(s)).toBeUndefined()
  })
  it('reorders within a weekday and keeps the same next recipe', () => {
    const out = reorderRecipe([slot(1, ['a', 'b', 'c'], 0)], 1, 0, 2)
    expect(day(out, 1).recipeIds).toEqual(['b', 'c', 'a'])
    expect(nextRecipeId(day(out, 1))).toBe('a')
  })
  it('moves to another weekday', () => {
    const out = moveToWeekday([slot(1, ['a', 'b']), slot(2, ['c'])], 1, 2, 'a', 0)
    expect(day(out, 1).recipeIds).toEqual(['b'])
    expect(day(out, 2).recipeIds).toEqual(['a', 'c'])
    expect(nextRecipeId(day(out, 2))).toBe('c')
  })
})

describe('closeWeek (spec: moved counts as served, replaced or skipped stays next)', () => {
  const slots = [slot(1, ['a', 'b']), slot(2, ['c', 'd']), slot(3, ['e', 'f']), slot(4, ['g', 'h'])]
  const proposal = proposeWeek(slots, 'w')
  it('advances for served, moved, and holds for replaced and skipped', () => {
    let plan = proposal
    plan = swapDays(plan, 1, 4) // a moved to Thursday, g to Monday: both still served
    plan = placeRecipe(plan, 2, 'zzz') // c replaced
    plan = skipDay(plan, 3) // e skipped
    const out = closeWeek(slots, proposal, plan)
    expect(nextRecipeId(day(out, 1))).toBe('b') // a served
    expect(nextRecipeId(day(out, 4))).toBe('h') // g served (moved)
    expect(nextRecipeId(day(out, 2))).toBe('c') // replaced: stays next
    expect(nextRecipeId(day(out, 3))).toBe('e') // skipped: stays next
  })
  it('wraps at the end of the list and does not mutate input', () => {
    const s = [slot(1, ['a', 'b'], 1)]
    const p = proposeWeek(s, 'w')
    const out = closeWeek(s, p, p)
    expect(out[0].nextIndex).toBe(0)
    expect(s[0].nextIndex).toBe(1)
  })
  it('a cooked day counts as served', () => {
    const p = proposeWeek([slot(1, ['a', 'b'])], 'w')
    const cooked = { ...p, days: p.days.map((d) => (d.weekday === 1 ? { ...d, status: 'cooked' as const } : d)) }
    expect(closeWeek([slot(1, ['a', 'b'])], p, cooked)[0].nextIndex).toBe(1)
  })
})

describe('plan helpers', () => {
  const plan = proposeWeek([slot(1, ['a']), slot(2, ['b'])], 'w')
  const rec = (p: typeof plan, w: Weekday) => p.days.find((d) => d.weekday === w)!
  it('swap exchanges two days and lets a free day take the card', () => {
    const s = swapDays(plan, 1, 2)
    expect(rec(s, 1).recipeId).toBe('b')
    expect(rec(s, 2).recipeId).toBe('a')
    const free = swapDays(plan, 1, 6)
    expect(rec(free, 6).recipeId).toBe('a')
    expect(rec(free, 1).recipeId).toBeUndefined()
  })
  it('place replaces and un-skips; skip and unskip round trip', () => {
    const skipped = skipDay(plan, 1)
    expect(rec(skipped, 1)).toEqual({ weekday: 1, recipeId: 'a', status: 'skipped' })
    expect(rec(unskipDay(skipped, 1), 1)).toEqual({ weekday: 1, recipeId: 'a', status: 'planned' })
    expect(rec(placeRecipe(skipped, 1, 'z'), 1)).toEqual({ weekday: 1, recipeId: 'z', status: 'planned' })
  })
  it('never mutates the input plan', () => {
    const copy = JSON.stringify(plan)
    swapDays(plan, 1, 2); skipDay(plan, 1); placeRecipe(plan, 1, 'x')
    expect(JSON.stringify(plan)).toBe(copy)
  })
})

describe('acceptance: full week with zero input, no repeat until the list has cycled', () => {
  it('simulates several weeks', () => {
    let slots = WEEKDAYS.map((w) => slot(w, Array.from({ length: (w % 3) + 1 }, (_, i) => `r${w}-${i}`)))
    const seen = new Map<Weekday, string[]>()
    for (let week = 0; week < 12; week++) {
      const plan = proposeWeek(slots, `w${week}`)
      expect(plan.days.every((d) => d.recipeId)).toBe(true)
      for (const d of plan.days) seen.set(d.weekday, [...(seen.get(d.weekday) ?? []), d.recipeId!])
      slots = closeWeek(slots, plan, plan)
    }
    for (const w of WEEKDAYS) {
      const n = day(slots, w).recipeIds.length
      const history = seen.get(w)!
      for (let i = 0; i + n <= history.length; i++) {
        expect(new Set(history.slice(i, i + n)).size).toBe(n) // any n consecutive weeks are all distinct
      }
    }
  })
})
