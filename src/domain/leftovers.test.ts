import { describe, expect, it } from 'vitest'
import type { Leftover, PlannedDay, Recipe, Weekday, WeekPlan } from '../db/types'
import {
  addMonths, allowedMoves, canPlanOn, canStore, guidanceEatBy, isRiceDish, leftoverState, moveLeftover, profileFor, sortEatNext, thawTonight, useItUp, userEatBy,
} from './leftovers'
import { CATALOG } from './catalog'
import { closeWeek, isFreeDay, skipDay, swapDays, unskipDay } from './rotation'
import { fillMyWeek, type SuggestInput } from './suggest'
import { lastCookedFrom } from '../db/week'

const MON = '2026-12-14'
const p2 = profileFor(2)
const leftover = (o: Partial<Leftover> = {}): Leftover => ({
  id: 'l1', batchId: 'b1', title: 'Lasagne', place: 'fridge', portionsLeft: 2, cookedOn: MON, storedOn: MON,
  eatBy: '2026-12-16', guidanceEatBy: '2026-12-16', eatByOrigin: 'guidance', ...o,
})
const recipe = (o: Partial<Recipe> = {}): Recipe => ({ id: 'r', title: 'r', steps: [], sourceType: 'manual', tags: {}, ...o })
const plan = (days: Partial<PlannedDay>[] = []): WeekPlan => ({
  weekStart: MON,
  days: ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((weekday) => ({ weekday, status: 'planned' as const, ...days.find((d) => d.weekday === weekday) })),
})

describe('eat-by counting', () => {
  it('counts the cooking day as day 0: Monday plus 2 is Wednesday', () => {
    expect(guidanceEatBy('fridge', MON, { profile: p2 })).toEqual({ eatBy: '2026-12-16', source: 'fridge' })
  })
  it('follows the fridge setting 3 and 4', () => {
    expect(guidanceEatBy('fridge', MON, { profile: profileFor(3) }).eatBy).toBe('2026-12-17')
    expect(guidanceEatBy('fridge', MON, { profile: profileFor(4) }).eatBy).toBe('2026-12-18')
  })
  it('gives each profile its own rice, thawed and freezer limits (§6, 20 December 2026)', () => {
    expect([2, 3, 4].map((n) => profileFor(n as 2 | 3 | 4)).map((p) => [p.riceDays, p.thawedDays, p.freezerBestMonths])).toEqual([[1, 1, 2], [1, 2, 3], [3, 3, 4]])
    expect(guidanceEatBy('fridge', MON, { rice: true, profile: p2 })).toEqual({ eatBy: '2026-12-15', source: 'rice' })
    expect(guidanceEatBy('fridge', MON, { rice: true, profile: profileFor(4) })).toEqual({ eatBy: '2026-12-17', source: 'rice' })
    expect(guidanceEatBy('fridge', MON, { thawedOn: '2026-12-20', profile: p2 })).toEqual({ eatBy: '2026-12-21', source: 'thawed' })
    expect(guidanceEatBy('fridge', MON, { thawedOn: '2026-12-20', profile: profileFor(3) }).eatBy).toBe('2026-12-22')
  })
  it('stores the freezer months on freezing and the rice flag on a rice limit', () => {
    const kitchen = leftover({ place: 'kitchen', eatBy: '2026-12-16', guidanceEatBy: '2026-12-16' })
    expect(moveLeftover(kitchen, 'freezer', MON, { profile: profileFor(4) })).toMatchObject({ freezerBestMonths: 4, rice: undefined })
    expect(moveLeftover(kitchen, 'fridge', MON, { profile: profileFor(4), rice: true })).toMatchObject({ eatBy: '2026-12-17', rice: true })
  })
  it('has no eat-by date in the freezer; kitchen uses the recipe days (default 2)', () => {
    expect(guidanceEatBy('freezer', MON, { profile: p2 })).toEqual({ source: 'freezer' })
    expect(guidanceEatBy('kitchen', MON, { recipe: { roomTempDays: 4 }, profile: p2 }).eatBy).toBe('2026-12-18')
    expect(guidanceEatBy('kitchen', MON, { profile: p2 }).eatBy).toBe('2026-12-16')
  })
})

describe('rice and storage places', () => {
  it('detects rice from the flag, else from rice items', () => {
    expect(isRiceDish(recipe({ containsCookedRice: false }), [{ itemId: 'rice' }])).toBe(false)
    expect(isRiceDish(recipe({ containsCookedRice: true }), [])).toBe(true)
    expect(isRiceDish(recipe(), [{ itemId: 'tomato' }, { itemId: 'basmati' }])).toBe(true)
    expect(isRiceDish(undefined, [{ itemId: 'wild_rice' }])).toBe(true)
    expect(isRiceDish(recipe(), [{ itemId: 'rice_noodles' }])).toBe(false)
  })
  it('gates the kitchen and the freezer', () => {
    expect(canStore('kitchen', recipe())).toBe(false)
    expect(canStore('kitchen', undefined)).toBe(false)
    expect(canStore('kitchen', recipe({ keepsAtRoomTemp: true }))).toBe(true)
    expect(canStore('freezer', recipe({ freezable: 'no' }))).toBe(false)
    expect(canStore('freezer', recipe({ freezable: 'unknown' }))).toBe(true)
    expect(canStore('freezer', undefined)).toBe(true)
  })
})

describe('cooked rice in the catalog', () => {
  // Rice by name, but not cooked rice on the plate. A new rice item goes here or into RICE_ITEMS.
  const NOT_COOKED_RICE = ['rice_noodles', 'rice_paper', 'rice_cakes']
  const byName = CATALOG.filter((c) => /(^|_)rice(_|$)/.test(c.id) || /\brice\b|risotto/i.test(c.name.en) || /reis(?!e)|risotto/i.test(c.name.de))

  it('every rice item of the catalog is classified', () => {
    expect(byName.length).toBeGreaterThan(NOT_COOKED_RICE.length)
    const notRice = byName.filter((c) => !isRiceDish(undefined, [{ itemId: c.id }])).map((c) => c.id)
    expect(notRice.sort()).toEqual([...NOT_COOKED_RICE].sort())
  })
})

describe('moves', () => {
  it('a leftover past its eat-by date has no moves in any place', () => {
    for (const place of ['fridge', 'kitchen'] as const) {
      expect(allowedMoves(leftover({ place, eatBy: MON }), '2026-12-15')).toEqual([])
      expect(() => moveLeftover(leftover({ place, eatBy: MON }), 'freezer', '2026-12-15', ctx)).toThrow()
      expect(allowedMoves(leftover({ place, eatBy: MON }), MON)).not.toEqual([])
    }
    expect(allowedMoves(leftover({ place: 'fridge', thawedOn: MON, eatBy: MON }), '2026-12-15')).toEqual([])
    // The freezer has no eat-by date.
    expect(allowedMoves(leftover({ place: 'freezer', eatBy: undefined }), '2027-12-15')).toEqual(['fridge'])
  })

  const ctx = { profile: p2 }
  it('allows fridge to freezer until the eat-by date, never for a thawed one', () => {
    expect(allowedMoves(leftover(), '2026-12-16')).toEqual(['freezer'])
    expect(allowedMoves(leftover(), '2026-12-17')).toEqual([])
    expect(allowedMoves(leftover({ thawedOn: MON }), MON)).toEqual([])
    expect(allowedMoves(leftover(), MON, { freezable: 'no' })).toEqual([])
    expect(allowedMoves(leftover({ place: 'kitchen' }), MON)).toEqual(['fridge', 'freezer'])
    expect(allowedMoves(leftover({ place: 'freezer' }), MON)).toEqual(['fridge'])
  })
  it('freezing drops the eat-by date; thawing sets thaw date plus 1 day', () => {
    const frozen = moveLeftover(leftover(), 'freezer', '2026-12-15', ctx)
    expect(frozen).toMatchObject({ place: 'freezer', eatBy: undefined, guidanceEatBy: undefined, frozenOn: '2026-12-15' })
    const thawed = moveLeftover(frozen, 'fridge', '2026-12-20', ctx)
    expect(thawed).toMatchObject({ place: 'fridge', thawedOn: '2026-12-20', eatBy: '2026-12-21', guidanceEatBy: '2026-12-21' })
    expect(() => moveLeftover(thawed, 'freezer', '2026-12-20', ctx)).toThrow()
  })
})

describe('user eat-by date', () => {
  it('takes an earlier or a later date as is', () => {
    expect(userEatBy('2026-12-16', '2026-12-15')).toEqual({ eatBy: '2026-12-15', origin: 'user' })
    expect(userEatBy('2026-12-16', '2026-12-17')).toEqual({ eatBy: '2026-12-17', origin: 'user' })
    expect(userEatBy('2026-12-16', '2026-12-16')).toEqual({ eatBy: '2026-12-16', origin: 'guidance' })
  })
  it("planning follows the user's date, later or earlier than the guidance", () => {
    const later = leftover({ eatBy: '2026-12-19', eatByOrigin: 'user' })
    expect(canPlanOn(later, '2026-12-19', MON)).toBe(true)
    expect(canPlanOn(later, '2026-12-20', MON)).toBe(false)
    expect(later.guidanceEatBy).toBe('2026-12-16')
    const earlier = leftover({ eatBy: '2026-12-15', eatByOrigin: 'user' })
    expect(canPlanOn(earlier, '2026-12-16', MON)).toBe(false)
  })
})

describe('state', () => {
  const l = leftover() // eat by Wed 16
  it('is fresh at 2 days, soon at 1, last at 0, past below 0', () => {
    expect(leftoverState(l, '2026-12-14')).toMatchObject({ state: 'fresh', daysLeft: 2 })
    expect(leftoverState(l, '2026-12-15')).toMatchObject({ state: 'soon', daysLeft: 1 })
    expect(leftoverState(l, '2026-12-16')).toMatchObject({ state: 'last', daysLeft: 0 })
    expect(leftoverState(l, '2026-12-17')).toMatchObject({ state: 'past', daysLeft: -1 })
  })
  it('is frozen in the freezer, and quality drops after 3 months', () => {
    const f = leftover({ place: 'freezer', eatBy: undefined, frozenOn: '2026-09-19' })
    expect(leftoverState(f, '2026-12-19')).toEqual({ state: 'frozen', qualityDropped: false })
    expect(leftoverState(f, '2026-12-20').qualityDropped).toBe(true)
    const strict = { ...f, freezerBestMonths: 2 }
    expect(leftoverState(strict, '2026-11-19').qualityDropped).toBe(false)
    expect(leftoverState(strict, '2026-11-20').qualityDropped).toBe(true)
  })
})

describe('sortEatNext', () => {
  it('puts past eat-by first, then soonest, older batch on a tie, freezer last oldest first', () => {
    const list = [
      leftover({ id: 'frozenNew', place: 'freezer', eatBy: undefined, cookedOn: '2026-12-10' }),
      leftover({ id: 'later', eatBy: '2026-12-18' }),
      leftover({ id: 'tieNew', eatBy: '2026-12-16', cookedOn: '2026-12-14' }),
      leftover({ id: 'frozenOld', place: 'freezer', eatBy: undefined, cookedOn: '2026-11-01' }),
      leftover({ id: 'past', eatBy: '2026-12-12', cookedOn: '2026-12-10' }),
      leftover({ id: 'tieOld', eatBy: '2026-12-16', cookedOn: '2026-12-13' }),
    ]
    expect(sortEatNext(list).map((l) => l.id)).toEqual(['past', 'tieOld', 'tieNew', 'later', 'frozenOld', 'frozenNew'])
  })
})

describe('canPlanOn', () => {
  it('refuses past dates, past leftovers and dates after the eat-by date; frozen takes any date from today', () => {
    expect(canPlanOn(leftover(), '2026-12-16', MON)).toBe(true)
    expect(canPlanOn(leftover(), '2026-12-17', MON)).toBe(false)
    expect(canPlanOn(leftover(), '2026-12-13', MON)).toBe(false)
    expect(canPlanOn(leftover(), '2026-12-16', '2026-12-17')).toBe(false)
    const f = leftover({ place: 'freezer', eatBy: undefined, guidanceEatBy: undefined })
    expect(canPlanOn(f, '2027-02-01', MON)).toBe(true)
    expect(canPlanOn(f, '2026-12-13', MON)).toBe(false)
  })
  it('thawTonight is true for a frozen leftover planned tomorrow', () => {
    const f = leftover({ place: 'freezer' })
    const wk = plan([{ weekday: 3, leftoverId: 'l1' }])
    expect(thawTonight(f, [wk], '2026-12-15', 'de-DE')).toBe(true)
    expect(thawTonight(f, [wk], '2026-12-14', 'de-DE')).toBe(false)
    expect(thawTonight(leftover(), [wk], '2026-12-15', 'de-DE')).toBe(false)
  })
})

describe('useItUp', () => {
  const base = { locale: 'de-DE', today: MON }
  it('puts a fridge leftover on the earliest free day up to its eat-by date', () => {
    const p = plan([{ weekday: 1, recipeId: 'a' }])
    const out = useItUp({ ...base, plan: p, leftovers: [leftover()] })
    expect(out).toEqual([{
      weekday: 2, leftoverId: 'l1', kind: 'free', portions: 2,
      reason: { key: 'leftover.useUp', params: { title: 'Lasagne', portions: 2, eatBy: '2026-12-16' } },
    }])
  })
  it('skips days before today and skipped days; one suggestion per free day', () => {
    const p = plan([{ weekday: 2, status: 'skipped' }])
    const out = useItUp({ ...base, today: '2026-12-15', plan: p, leftovers: [leftover({ id: 'a' }), leftover({ id: 'b', title: 'Soup' })] })
    expect(out.map((s) => [s.leftoverId, s.weekday])).toEqual([['a', 3]]) // the only free day in range; b gets nothing
  })
  it('suggests a leftover again when its planned day is over', () => {
    const p = plan([{ weekday: 1, leftoverId: 'l1', portionsPlanned: 2 }])
    expect(useItUp({ ...base, plan: p, leftovers: [leftover()] })).toEqual([])
    expect(useItUp({ ...base, today: '2026-12-15', plan: p, leftovers: [leftover()] })).toMatchObject([{ leftoverId: 'l1', weekday: 2 }])
  })
  it('suggests a swap on the eat-by day when no free day exists, and nothing when that day is not a recipe', () => {
    const full = plan(([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((weekday) => ({ weekday, recipeId: `r${weekday}` })))
    const swap = useItUp({ ...base, plan: full, leftovers: [leftover()] })
    expect(swap).toMatchObject([{ weekday: 3, kind: 'swap', reason: { key: 'leftover.swapIn' } }])
    const mixed = plan(([1, 2, 4, 5, 6, 7] as Weekday[]).map((weekday): Partial<PlannedDay> => ({ weekday, recipeId: `r${weekday}` })).concat([{ weekday: 3, status: 'skipped' }]))
    expect(useItUp({ ...base, plan: mixed, leftovers: [leftover()] })).toEqual([])
  })
  it('orders by soonest eat-by date and ignores planned and past leftovers', () => {
    const a = leftover({ id: 'a', eatBy: '2026-12-17', guidanceEatBy: '2026-12-17' })
    const b = leftover({ id: 'b', eatBy: '2026-12-15', guidanceEatBy: '2026-12-15' })
    const past = leftover({ id: 'p', eatBy: '2026-12-10', guidanceEatBy: '2026-12-10' })
    const planned = leftover({ id: 'q' })
    const p = plan([{ weekday: 7, leftoverId: 'q' }])
    const out = useItUp({ ...base, plan: p, leftovers: [a, b, past, planned] })
    expect(out.map((s) => [s.leftoverId, s.weekday])).toEqual([['b', 1], ['a', 2]])
  })
  it('suggests at most one frozen leftover, oldest first, on the last free day', () => {
    const f1 = leftover({ id: 'f1', place: 'freezer', eatBy: undefined, guidanceEatBy: undefined, cookedOn: '2026-10-01' })
    const f2 = leftover({ id: 'f2', place: 'freezer', eatBy: undefined, guidanceEatBy: undefined, cookedOn: '2026-11-01' })
    const out = useItUp({ ...base, plan: plan([{ weekday: 7, recipeId: 'x' }]), leftovers: [f2, f1] })
    expect(out).toEqual([{
      weekday: 6, leftoverId: 'f1', kind: 'free', portions: 2,
      reason: { key: 'leftover.fromFreezer', params: { title: 'Lasagne', portions: 2 } },
    }])
  })
})

describe('Fill my week', () => {
  const input = (leftovers: Leftover[]): SuggestInput => ({
    recipes: [recipe({ id: 'a', title: 'a' }), recipe({ id: 'b', title: 'b' })], lines: [], inStock: new Set(), isPerishable: () => false,
    dayProfiles: [], plan: plan([{ weekday: 1, recipeId: 'x' }]), now: 1e12,
    leftovers: { locale: 'de-DE', today: MON, leftovers },
  })
  it('places leftovers first as leftover days, then recipes on the rest', () => {
    const r = fillMyWeek(input([leftover()]))
    expect(r.addedLeftovers).toHaveLength(1)
    expect(r.plan.days[1]).toEqual({ weekday: 2, leftoverId: 'l1', portionsPlanned: 2, status: 'planned' })
    expect(r.added.map((s) => s.weekday)).not.toContain(2)
    expect(r.plan.days.filter((d) => d.recipeId).length).toBe(1 + r.added.length)
    expect(r.plan.days.filter((d) => isFreeDay(d))).toHaveLength(7 - 1 - 1 - r.added.length) // x, the leftover, and the recipes
  })
  it('works as before without leftovers', () => {
    const i = input([])
    delete i.leftovers
    expect(fillMyWeek(i).addedLeftovers).toEqual([])
  })
})

describe('leftover days count as taken', () => {
  const p = plan([{ weekday: 2, leftoverId: 'l1', portionsPlanned: 2 }])
  it('is not free; skipped empty day is not free either', () => {
    expect(isFreeDay(p.days[1])).toBe(false)
    expect(isFreeDay(p.days[0])).toBe(true)
    expect(isFreeDay(undefined)).toBe(true)
    expect(isFreeDay({ weekday: 1, status: 'skipped' })).toBe(false)
  })
  it('swap, skip and unskip keep the leftover fields with the day', () => {
    const swapped = swapDays(p, 2, 5)
    expect(swapped.days[4]).toEqual({ weekday: 5, leftoverId: 'l1', portionsPlanned: 2, status: 'planned' })
    expect(swapped.days[1]).toEqual({ weekday: 2, status: 'planned' })
    const skipped = skipDay(p, 2)
    expect(skipped.days[1]).toEqual({ weekday: 2, status: 'skipped' }) // the leftover leaves a skipped day (§8)
    expect(unskipDay(skipped, 2).days[1]).toEqual({ weekday: 2, status: 'planned' })
  })
  it('a done day does not skip or swap', () => {
    const done = plan([{ weekday: 2, leftoverId: 'l1', portionsPlanned: 2, status: 'cooked' }])
    expect(skipDay(done, 2)).toBe(done)
    expect(swapDays(done, 2, 5)).toBe(done)
  })
  it('keeps a batch multiplier through a swap', () => {
    const q = plan([{ weekday: 1, recipeId: 'a', batchMultiplier: 2 }])
    expect(swapDays(q, 1, 3).days[2]).toEqual({ weekday: 3, recipeId: 'a', batchMultiplier: 2, status: 'planned' })
  })
  it('closeWeek leaves the proposed recipe next in line when a leftover took its day', () => {
    const slots = [{ id: 's', weekday: 2 as Weekday, recipeIds: ['a', 'b'], nextIndex: 0 }]
    const proposal = plan([{ weekday: 2, recipeId: 'a' }])
    expect(closeWeek(slots, proposal, p)[0].nextIndex).toBe(0)
    expect(closeWeek(slots, proposal, proposal)[0].nextIndex).toBe(1)
  })
  it('lastCookedFrom ignores leftover days', () => {
    const cooked = plan([{ weekday: 2, leftoverId: 'l1', status: 'cooked' }])
    expect(lastCookedFrom([cooked], new Date(2026, 11, 20), 'de-DE')).toEqual({})
  })
})

describe('addMonths', () => {
  it('clamps to the end of a shorter month', () => {
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28')
    expect(addMonths('2026-08-31', 3)).toBe('2026-11-30')
    expect(addMonths('2026-12-15', 3)).toBe('2027-03-15')
  })
})
