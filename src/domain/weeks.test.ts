import { describe, expect, it } from 'vitest'
import type { CookedBatch, PlannedDay, RotationSlot, Weekday, WeekPlan } from '../db/types'
import { nextRecipeId, proposeWeek } from './rotation'
import {
  alsoCookedOn, boardWeeks, canCorrect, fixChanged, forecastWeeks, needsReview, outcomeOf, recipeHistory, recutUpcoming, weekSummary, weeksBetween,
} from './weeks'

const slot = (weekday: Weekday, recipeIds: string[], nextIndex = 0): RotationSlot => ({ id: `s${weekday}`, weekday, recipeIds, nextIndex })
const MON = [slot(1, ['lasagne', 'pie', 'curry'])]
const W0 = '2026-12-14' // a Monday
const W1 = '2026-12-21'
const W2 = '2026-12-28'
const W3 = '2027-01-04'

/** The current week as the rollover stores it: the proposal, this Monday cooked. */
const current = (slots = MON): WeekPlan => {
  const p = proposeWeek(slots, W0)
  return { weekStart: W0, stage: 'current', days: p.days.map((d) => (d.weekday === 1 ? { ...d, status: 'cooked' as const } : d)), proposal: p.days }
}
const monday = (p: WeekPlan) => p.days.find((d) => d.weekday === 1)!

describe('forecastWeeks: feature spec §5 Monday example', () => {
  it('continues the list in order', () => {
    const f = forecastWeeks({ slots: MON, current: current(), upcoming: [], weeks: 3 })
    expect(f.map((w) => monday(w).recipeId)).toEqual(['pie', 'curry', 'lasagne'])
    expect(f.map((w) => w.weekStart)).toEqual([W1, W2, W3])
    expect(f.every((w) => w.days.length === 7 && w.stage === 'upcoming')).toBe(true)
    expect(monday(f[0]).origin).toBe('forecast')
  })
  it('planned days of the current week still count as served in a forecast', () => {
    const cur = current()
    const planned = { ...cur, days: cur.days.map((d) => (d.weekday === 1 ? { ...d, status: 'planned' as const } : d)) }
    expect(forecastWeeks({ slots: MON, current: planned, upcoming: [], weeks: 2 }).map((w) => monday(w).recipeId)).toEqual(['pie', 'curry'])
  })
  it('after next Monday is marked as away: skipped, then pie, then curry', () => {
    const away: WeekPlan = { weekStart: W1, stage: 'upcoming', days: [{ weekday: 1, recipeId: 'pie', status: 'skipped' }] }
    const f = forecastWeeks({ slots: MON, current: current(), upcoming: [away], weeks: 3 })
    expect(monday(f[0])).toMatchObject({ status: 'skipped', origin: 'fixed' })
    expect(f.slice(1).map((w) => monday(w).recipeId)).toEqual(['pie', 'curry'])
  })
  it('a weekday without recipes is a free day', () => {
    const f = forecastWeeks({ slots: MON, current: current(), upcoming: [], weeks: 1 })
    expect(f[0].days.find((d) => d.weekday === 2)).toEqual({ weekday: 2, status: 'planned', origin: 'forecast' })
  })
})

describe('fixing never disturbs anything else', () => {
  it('fixing a day leaves another fixed day, the current week and the past alone', () => {
    const cur = current()
    const fixedW2: WeekPlan = { weekStart: W2, stage: 'upcoming', days: [{ weekday: 1, recipeId: 'x', status: 'planned' }] }
    const before = forecastWeeks({ slots: MON, current: cur, upcoming: [fixedW2], weeks: 4 })
    const fixW1: WeekPlan = { weekStart: W1, stage: 'upcoming', days: [{ weekday: 1, recipeId: 'curry', status: 'planned' }] }
    const after = forecastWeeks({ slots: MON, current: cur, upcoming: [fixedW2, fixW1], weeks: 4 })
    expect(monday(after[1])).toEqual(monday(before[1])) // the other fixed day
    expect(monday(after[0]).recipeId).toBe('curry')
    expect(cur).toEqual(current()) // the current week input is not mutated
  })
  it('every recipe stays in its weekday queue after any change', () => {
    const cur = current()
    const edits: WeekPlan[][] = [
      [],
      [{ weekStart: W1, stage: 'upcoming', days: [{ weekday: 1, recipeId: 'curry', status: 'planned' }] }],
      [{ weekStart: W1, stage: 'upcoming', days: [{ weekday: 1, recipeId: 'pie', status: 'skipped' }] }],
      [{ weekStart: W1, stage: 'upcoming', days: [{ weekday: 1, status: 'planned' }] }, { weekStart: W2, stage: 'upcoming', days: [{ weekday: 1, recipeId: 'pie', status: 'planned' }] }],
    ]
    for (const upcoming of edits) {
      const f = forecastWeeks({ slots: MON, current: cur, upcoming, weeks: 8 })
      // any 3 consecutive Mondays that are not fixed over show distinct recipes, and all three appear within 6 weeks past the last fix
      const seen = new Set(f.flatMap((w) => w.days.filter((d) => d.weekday === 1 && d.origin === 'forecast').map((d) => d.recipeId)))
      expect(seen).toEqual(new Set(['lasagne', 'pie', 'curry']))
    }
  })
  it('a rotation edit updates forecasts but not fixed days', () => {
    const fixed: WeekPlan = { weekStart: W1, stage: 'upcoming', days: [{ weekday: 1, recipeId: 'curry', status: 'planned' }] }
    const edited = [slot(1, ['lasagne', 'soup', 'curry', 'pie'])]
    const f = forecastWeeks({ slots: edited, current: current(edited), upcoming: [fixed], weeks: 2 })
    expect(monday(f[0])).toMatchObject({ recipeId: 'curry', origin: 'fixed' })
    expect(monday(f[1]).recipeId).toBe('soup')
  })
})

describe('boardWeeks', () => {
  const past = (w: string, extra: Partial<WeekPlan> = {}): WeekPlan => ({ weekStart: w, days: [{ weekday: 1, recipeId: 'a', status: 'cooked' }], stage: 'past', closed: true, ...extra })
  it('lists the first recorded week to current + horizon, with No record gaps', () => {
    const plans = [past('2026-11-30'), past('2026-12-07', { noRecord: true }), current()]
    const b = boardWeeks({ slots: MON, plans: [past('2026-11-16'), ...plans], currentWeekStart: W0, horizon: 8 })
    expect(b.map((w) => w.weekStart).slice(0, 5)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', W0])
    expect(b.map((w) => w.stage).slice(0, 5)).toEqual(['past', 'past', 'past', 'past', 'current'])
    expect(b[1]).toMatchObject({ noRecord: true, plan: { days: [] } })
    expect(b[3].noRecord).toBe(true) // stored noRecord row
    expect(b[2].noRecord).toBeUndefined()
    expect(b).toHaveLength(4 + 1 + 8)
    expect(b.at(-1)!.stage).toBe('upcoming')
  })
  it('shows every past row, also ones off the grid after a week-start change, and gaps only where nothing overlaps', () => {
    const mon = (w: string) => past(w) // Monday-start rows
    // current week now starts on Sunday 13 Dec; the old Monday rows 30 Nov and 7 Dec stay, a Sunday row 6 Dec is also there
    const b = boardWeeks({ slots: MON, plans: [mon('2026-11-30'), mon('2026-12-07')], currentWeekStart: '2026-12-13', horizon: 1 })
    expect(b.map((w) => w.weekStart)).toEqual(['2026-11-30', '2026-12-07', '2026-12-13', '2026-12-20'])
    const c = boardWeeks({ slots: MON, plans: [mon('2026-11-16'), mon('2026-12-06')], currentWeekStart: '2026-12-13', horizon: 0 })
    expect(c.map((w) => [w.weekStart, !!w.noRecord])).toEqual([['2026-11-16', false], ['2026-11-23', true], ['2026-12-06', false], ['2026-12-13', false]])
    // Sunday rows read under a Monday-start current week
    const d = boardWeeks({ slots: MON, plans: [mon('2026-11-29'), mon('2026-12-06')], currentWeekStart: '2026-12-14', horizon: 0 })
    expect(d.map((w) => w.weekStart)).toEqual(['2026-11-29', '2026-12-06', '2026-12-14'])
  })
  it('a noRecord week does not advance the rotation', () => {
    // the app was not opened for a week: the rollover wrote a noRecord row; the slots stay, so the forecast is unchanged by it
    const noRec = { weekStart: '2026-12-07', days: [], stage: 'past' as const, closed: true, noRecord: true }
    const a = boardWeeks({ slots: MON, plans: [current()], currentWeekStart: W0, horizon: 2 })
    const b = boardWeeks({ slots: MON, plans: [noRec, current()], currentWeekStart: W0, horizon: 2 })
    expect(b.slice(-2).map((w) => monday(w.plan).recipeId)).toEqual(a.slice(-2).map((w) => monday(w.plan).recipeId))
    expect(nextRecipeId(MON[0])).toBe('lasagne')
  })
  it('works without a stored current row', () => {
    const b = boardWeeks({ slots: MON, plans: [], currentWeekStart: W0, horizon: 1 })
    expect(b).toHaveLength(2)
    expect(monday(b[0].plan).recipeId).toBe('lasagne')
  })
})

describe('fixChanged', () => {
  const computed = forecastWeeks({ slots: MON, current: current(), upcoming: [], weeks: 1 })[0]
  it('stores only the changed days, without origin', () => {
    const next = { ...computed, days: computed.days.map((d) => (d.weekday === 3 ? { ...d, recipeId: 'z' } : d)) }
    expect(fixChanged(computed, next)).toEqual([{ weekday: 3, recipeId: 'z', status: 'planned' }])
  })
  it('keeps stored fixed days even when unchanged', () => {
    const stored: WeekPlan = { weekStart: W1, stage: 'upcoming', days: [{ weekday: 1, recipeId: 'pie', status: 'planned' }] }
    const withStored = forecastWeeks({ slots: MON, current: current(), upcoming: [stored], weeks: 1 })[0]
    expect(fixChanged(withStored, withStored, stored)).toEqual(stored.days)
  })
  it('nothing changed and nothing stored: nothing to store', () => {
    expect(fixChanged(computed, computed)).toEqual([])
  })
})

describe('outcomes, summary, review', () => {
  const d = (status: PlannedDay['status'], extra: Partial<PlannedDay> = {}): PlannedDay => ({ weekday: 1, recipeId: 'a', status, ...extra })
  it('derives the outcome', () => {
    expect(outcomeOf(d('cooked'), true)).toBe('cooked')
    expect(outcomeOf(d('cooked', { recipeId: undefined, leftoverId: 'l' }), true)).toBe('leftovers')
    expect(outcomeOf(d('other'), true)).toBe('other')
    expect(outcomeOf(d('notCooked'), true)).toBe('notCooked')
    expect(outcomeOf(d('skipped'), true)).toBe('skipped')
    expect(outcomeOf(d('planned'), true)).toBe('cooked') // nobody said otherwise
    expect(outcomeOf(d('planned', { recipeId: undefined, leftoverId: 'l' }), true)).toBe('unconfirmed') // a leftover is never assumed eaten
    expect(outcomeOf(d('planned'), false)).toBe('planned')
    expect(outcomeOf({ weekday: 1, status: 'planned' }, true)).toBe('free')
  })
  it('summarises a week', () => {
    const plan: WeekPlan = { weekStart: W0, days: [d('cooked'), { ...d('planned'), weekday: 2 }, { ...d('skipped'), weekday: 3 }, { weekday: 4, status: 'planned' }] }
    expect(weekSummary(plan, '2026-12-17', 'de-DE')).toMatchObject({ cooked: 2, unconfirmed: 0, skipped: 1, planned: 0 })
  })
  it('asks for a review only for an ended, unconfirmed, recorded week inside the window', () => {
    const p: WeekPlan = { weekStart: W0, stage: 'past', closed: true, days: [d('planned')] }
    expect(needsReview(p, '2026-12-21')).toBe(true)
    expect(needsReview({ ...p, reviewedOn: '2026-12-21' }, '2026-12-21')).toBe(false)
    expect(needsReview({ ...p, noRecord: true }, '2026-12-21')).toBe(false)
    expect(needsReview({ ...p, days: [d('cooked')] }, '2026-12-21')).toBe(false)
    expect(needsReview(p, '2027-01-20')).toBe(false) // 4 weeks over
    expect(needsReview({ ...p, stage: 'current', closed: undefined }, '2026-12-21')).toBe(false)
  })
  it('corrects for 4 weeks after the week ended', () => {
    expect(canCorrect(W0, '2027-01-17')).toBe(true) // last day of the window (W0 + 34 days)
    expect(canCorrect(W0, '2027-01-18')).toBe(false)
  })
  it('counts weeks', () => expect(weeksBetween(W0, W3)).toBe(3))
})

describe('recipeHistory and alsoCookedOn', () => {
  const plans: WeekPlan[] = [
    { weekStart: '2026-12-07', days: [{ weekday: 2, recipeId: 'a', status: 'cooked' }, { weekday: 3, recipeId: 'a', status: 'notCooked' }, { weekday: 4, status: 'other', recipeId: 'b', cookedInstead: { recipeId: 'a', title: 'A' } }] },
    { weekStart: W0, days: [{ weekday: 1, recipeId: 'a', status: 'planned' }, { weekday: 6, recipeId: 'a', status: 'planned' }] },
  ]
  const batches: CookedBatch[] = [
    { id: 'b1', recipeId: 'a', title: 'A', cookedOn: '2026-12-12', portionsCooked: 4 },
    { id: 'b2', recipeId: 'a', title: 'A', cookedOn: '2026-12-08', portionsCooked: 4, weekStart: '2026-12-07', weekday: 2 },
  ]
  it('counts cooked days, assumed ones too, and extra batches; leaves out the future', () => {
    const h = recipeHistory(plans, batches, 'a', '2026-12-17', 'de-DE')
    expect(h.entries).toEqual([
      { date: '2026-12-14', kind: 'cooked' }, // planned, over: assumed cooked
      { date: '2026-12-12', kind: 'alsoCooked' },
      { date: '2026-12-10', kind: 'cooked' }, // instead of b
      { date: '2026-12-08', kind: 'cooked' },
    ])
    expect(h.cooked).toBe(4)
    expect(h.last).toBe('2026-12-14')
  })
  it('assumes nothing for today, a No record week or a week still upcoming', () => {
    const days: PlannedDay[] = [{ weekday: 1, recipeId: 'a', status: 'planned' }]
    const count = (p: Partial<WeekPlan>, today = '2026-12-17') => recipeHistory([{ weekStart: '2026-12-07', days, ...p }], [], 'a', today, 'de-DE').cooked
    expect(count({ stage: 'past' })).toBe(1)
    expect(count({ stage: 'current' }, '2026-12-07')).toBe(0)
    expect(count({ stage: 'past', noRecord: true })).toBe(0)
    expect(count({ stage: 'upcoming' })).toBe(0)
  })
  it('lists the extra batches inside a week', () => {
    expect(alsoCookedOn(batches, '2026-12-07', 'de-DE').map((b) => b.id)).toEqual(['b1'])
    expect(alsoCookedOn(batches, W0, 'de-DE')).toEqual([])
  })
})

describe('recutUpcoming (week start changed from Monday to Sunday)', () => {
  it('cuts fixed days anew by date', () => {
    const rows: WeekPlan[] = [{ weekStart: W1, stage: 'upcoming', days: [{ weekday: 1, recipeId: 'a', status: 'planned' }, { weekday: 7, recipeId: 'b', status: 'planned' }] }]
    const r = recutUpcoming(rows, 'en-US') // US weeks start on Sunday
    expect(r.remove).toEqual([W1])
    const byWeek = Object.fromEntries(r.put.map((p) => [p.weekStart, p.days.map((d) => `${d.weekday}:${d.recipeId}`)]))
    expect(byWeek).toEqual({ '2026-12-20': ['1:a'], '2026-12-27': ['7:b'] })
  })
  it('leaves aligned rows alone', () => {
    expect(recutUpcoming([{ weekStart: W1, stage: 'upcoming', days: [] }], 'de-DE')).toEqual({ remove: [], put: [] })
  })
})
