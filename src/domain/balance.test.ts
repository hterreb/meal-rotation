import { describe, expect, it } from 'vitest'
import type { BalanceCheck, NutritionFacts, PlannedDay, Recipe, RotationSlot, SuggestionFeedback, Weekday, WeekPlan } from '../db/types'
import { balancedProposal, rotationGaps, roundPool, weekValue, type BalanceInput } from './balance'
import type { Rating } from './nutrition'
import { closeWeek, proposeWeek } from './rotation'
import { fillMyWeek, proposeSwap, REASON_KEYS, suggestForFreeDays, type SuggestInput } from './suggest'
import { boardWeeks, forecastWeeks, fixChanged } from './weeks'

const slot = (weekday: Weekday, recipeIds: string[], nextIndex = 0): RotationSlot => ({ id: `s${weekday}`, weekday, recipeIds, nextIndex })
const W0 = '2026-12-14' // a Monday
const W1 = '2026-12-21'

const rating = (score: number): Rating => ({
  levels: { energy: 'low', fat: 'low', saturates: 'low', sugars: 'low', salt: 'low' },
  plus: { fibre: false, vegetables: false },
  score,
  label: score >= 8 ? 'light' : score <= 4 ? 'rich' : 'medium',
})
const facts = (over: Partial<NutritionFacts> = {}): NutritionFacts => ({
  recipeId: 'x', energyKcal: 500, fat: 10, saturates: 3, sugars: 5, salt: 1, servingWeight: 400,
  vegetableGrams: 0, meatGrams: 0, fishGrams: 0, pulseGrams: 0, wholegrainGrams: 0, origin: 'calculated', coverage: 1, assumptions: [], ...over,
}) as NutritionFacts

/** scores by recipe id; extra facts by recipe id. */
const ctx = (scores: Record<string, number>, f: Record<string, Partial<NutritionFacts>> = {}, checksOff: BalanceCheck[] = []): BalanceInput => ({
  recipeIdOf: (d) => d.recipeId,
  ratingOf: (id) => (id in scores ? rating(scores[id]) : undefined),
  factsOf: (id) => (id in scores || id in f ? facts({ recipeId: id, ...f[id] }) : undefined),
  recipeOf: () => undefined,
  checksOff,
})

// Spec §8: Monday list lasagne, shepherd's pie, veg curry; the week also holds pizza (Tue) and risotto (Wed).
const SLOTS = [slot(1, ['lasagne', 'pie', 'curry']), slot(2, ['pizza']), slot(3, ['risotto'])]
const SCORES = { lasagne: 3, pie: 3, curry: 9, pizza: 3, risotto: 4 }
const B = ctx(SCORES)
const monday = (p: WeekPlan) => p.days.find((d) => d.weekday === 1)!

/** The current week as the rollover stores it, Monday's lasagne cooked: the forecast starts from the slots at the start of that week. */
const currentWith = (slots = SLOTS): WeekPlan => {
  const p = proposeWeek(slots, W0)
  return { weekStart: W0, stage: 'current', days: p.days.map((d) => (d.weekday === 1 ? { ...d, status: 'cooked' as const } : d)), proposal: p.days }
}

describe('balanced order: forecast', () => {
  it('spec example: veg curry moves ahead for that Monday, the other two follow in the weeks after', () => {
    const f = forecastWeeks({ slots: SLOTS, current: currentWith(), upcoming: [], weeks: 3, balance: B })
    expect(f.map((w) => monday(w).recipeId)).toEqual(['curry', 'pie', 'curry'])
    expect(monday(f[0])).toMatchObject({ origin: 'forecast', balanced: true })
    expect(monday(f[1]).balanced).toBeUndefined() // pie is simply next now
    expect(monday(f[2])).toMatchObject({ recipeId: 'curry', balanced: true }) // round 2 begins: the lightest comes first again
  })
  it('every favourite comes up once per round', () => {
    const f = forecastWeeks({ slots: SLOTS, current: currentWith(), upcoming: [], weeks: 5, balance: B })
    // round 1 = lasagne (current week), curry, pie: nobody twice. Round 2 = curry, then lasagne, then pie.
    const ids = ['lasagne', ...f.map((w) => monday(w).recipeId)]
    expect(ids.slice(0, 3).sort()).toEqual(['curry', 'lasagne', 'pie'])
    expect(ids.slice(3, 6)).toEqual(['curry', 'lasagne', 'pie'])
  })
  it('without a balance input, or with nothing to gain, the list order stands', () => {
    const plain = forecastWeeks({ slots: SLOTS, current: currentWith(), upcoming: [], weeks: 3 })
    expect(plain.map((w) => monday(w).recipeId)).toEqual(['pie', 'curry', 'lasagne'])
    expect(plain.every((w) => w.days.every((d) => d.balanced === undefined))).toBe(true)
    const noData = forecastWeeks({ slots: SLOTS, current: currentWith(), upcoming: [], weeks: 3, balance: ctx({}) })
    expect(noData).toEqual(plain)
    const flat = forecastWeeks({ slots: SLOTS, current: currentWith(), upcoming: [], weeks: 3, balance: ctx({ lasagne: 5, pie: 5, curry: 5, pizza: 5, risotto: 5 }) })
    expect(flat).toEqual(plain)
  })
  it('fixed days are never moved', () => {
    const fixed: WeekPlan = { weekStart: W1, stage: 'upcoming', days: [{ weekday: 1, recipeId: 'pie', status: 'planned' }] }
    const f = forecastWeeks({ slots: SLOTS, current: currentWith(), upcoming: [fixed], weeks: 2, balance: B })
    expect(monday(f[0])).toEqual({ weekday: 1, recipeId: 'pie', status: 'planned', origin: 'fixed' })
    // pie was served on its fixed day (it is next in line), so curry follows
    expect(monday(f[1]).recipeId).toBe('curry')
  })
  it('the current week is not touched', () => {
    const cur = currentWith()
    const before = JSON.stringify(cur)
    forecastWeeks({ slots: SLOTS, current: cur, upcoming: [], weeks: 3, balance: B })
    expect(JSON.stringify(cur)).toBe(before)
    const board = boardWeeks({ slots: SLOTS, plans: [cur], currentWeekStart: W0, horizon: 2, balance: B })
    expect(board.find((w) => w.stage === 'current')!.plan).toBe(cur)
    expect(monday(board[1].plan).recipeId).toBe('curry')
  })
  it('a weekday never takes a favourite twice in a week and never one outside its own list', () => {
    const slots = [slot(1, ['x', 'a']), slot(2, ['y', 'a'])]
    const { plan, moved } = balancedProposal(slots, W1, [], ctx({ a: 9, x: 2, y: 2 }))
    const ids = plan.days.map((d) => d.recipeId).filter(Boolean)
    expect(ids).toEqual(['a', 'y']) // Monday takes a first; Tuesday cannot take it too
    expect(moved).toEqual([1])
  })
  it('keeps the rotation pointers right after balanced days are served', () => {
    let slots = SLOTS
    const served: string[] = []
    let proposal = proposeWeek(slots, W0)
    // close the current week with lasagne served, then follow the forecast for three weeks as if the user cooked every proposal
    slots = closeWeek(slots, proposal, { weekStart: W0, days: proposal.days })
    served.push(monday(proposal).recipeId!)
    for (let k = 1; k <= 5; k++) {
      proposal = balancedProposal(slots, W1, [], B).plan
      served.push(monday(proposal).recipeId!)
      slots = closeWeek(slots, proposal, { weekStart: W1, days: proposal.days })
    }
    expect(served).toEqual(['lasagne', 'curry', 'pie', 'curry', 'lasagne', 'pie'])
  })
  it('roundPool: from the pointer on, minus recipes served out of turn', () => {
    expect(roundPool({ ...slot(1, ['a', 'b', 'c', 'd'], 1), servedOutOfTurn: ['c'] })).toEqual(['b', 'd'])
    expect(roundPool(slot(1, []))).toEqual([])
  })
  it('a moved day does not count as a fixed change (fixChanged strips balanced)', () => {
    const f = forecastWeeks({ slots: SLOTS, current: currentWith(), upcoming: [], weeks: 1, balance: B })[0]
    expect(fixChanged(f, f)).toEqual([])
    expect(fixChanged(f, { ...f, days: f.days.map((d) => (d.weekday === 1 ? { ...d, balanced: undefined } : d)) })).toEqual([])
  })
})

// ---------- suggestions ----------

const recipe = (id: string, effort: Recipe['tags']['effort'] = 'normal', tags: Recipe['tags'] = {}): Recipe => ({ id, title: id, steps: [], sourceType: 'manual', tags: { effort, ...tags } })
const skipped = (weekday: Weekday): PlannedDay => ({ weekday, status: 'skipped' })
const onlyFree = (free: Weekday[], taken: PlannedDay[] = []): WeekPlan => ({
  weekStart: 'w',
  days: ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((w) => taken.find((d) => d.weekday === w) ?? (free.includes(w) ? { weekday: w, status: 'planned' as const } : skipped(w))),
})
const input = (over: Partial<SuggestInput>): SuggestInput => ({
  recipes: [], lines: [], inStock: new Set(), isPerishable: () => false, dayProfiles: [], plan: onlyFree([]), now: 1e12, ...over,
})
const normalDay = (w: Weekday) => ({ weekday: w, timeBudget: 'normal' as const })
const allNormal = ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map(normalDay)

describe('balance factor in suggestions', () => {
  const rs = [recipe('fishy'), recipe('plain')]
  const b = ctx({ fishy: 6, plain: 6 }, { fishy: { fishGrams: 120 } })
  it('ranks the recipe that meets an open check higher, and names the gain', () => {
    const s = suggestForFreeDays(input({ recipes: rs, plan: onlyFree([3]), dayProfiles: allNormal, balance: b }))
    expect(s).toHaveLength(1)
    expect(s[0].recipeId).toBe('fishy')
    expect(s[0].reason).toEqual({ key: 'reason.addsFish', params: {} })
    expect(REASON_KEYS).toContain(s[0].reason.key)
  })
  it('a lighter recipe wins and says so; absent balance changes nothing', () => {
    const light = ctx({ heavy: 3, light: 9 })
    const taken: PlannedDay[] = [{ weekday: 1, recipeId: 'pizza', status: 'planned' }, { weekday: 2, recipeId: 'pasta', status: 'planned' }]
    const base = input({ recipes: [recipe('heavy'), recipe('light')], plan: onlyFree([3], taken), dayProfiles: allNormal })
    const s = suggestForFreeDays({ ...base, balance: ctx({ heavy: 3, light: 9, pizza: 3, pasta: 3 }) })
    expect(s[0]).toMatchObject({ recipeId: 'light', reason: { key: 'reason.lighterThanWeek' } })
    expect(light).toBeDefined()
    const plain = suggestForFreeDays(base)
    expect(plain).toEqual(suggestForFreeDays({ ...base, balance: undefined }))
    expect(plain[0].reason.key).not.toMatch(/adds|lighter/i)
  })
  it('does not override effort fit: a recipe too slow for a busy day is not suggested for it', () => {
    const slowFish = recipe('slowFish', 'slow')
    const quick = recipe('quick', 'quick')
    const bb = ctx({ slowFish: 9, quick: 5 }, { slowFish: { fishGrams: 200 } })
    const busy = [{ weekday: 3 as Weekday, timeBudget: 'quick' as const }]
    const s = suggestForFreeDays(input({ recipes: [slowFish, quick], plan: onlyFree([3]), dayProfiles: busy, balance: bb }))
    expect(s[0].recipeId).toBe('quick')
  })
  it('dismissals still lower the pairing', () => {
    const fb: SuggestionFeedback[] = Array.from({ length: 4 }, (_, i) => ({ id: `f${i}`, weekStart: 'x', weekday: 3 as Weekday, recipeId: 'fishy', outcome: 'dismissed' as const }))
    const s = suggestForFreeDays(input({ recipes: rs, plan: onlyFree([3]), dayProfiles: allNormal, feedback: fb, balance: b }))
    expect(s[0].recipeId).toBe('plain')
  })
  it('use-it-up leftovers are placed before balance gets a say (Fill my week keeps them)', () => {
    const base = input({ recipes: rs, plan: onlyFree([3, 4]), dayProfiles: allNormal, balance: b })
    const out = fillMyWeek(base)
    expect(out.added.map((a) => a.recipeId).sort()).toEqual(['fishy', 'plain'])
  })
})

describe('Fill my week with balance', () => {
  it('fills free days for the best week score and the most checks met', () => {
    const lib = ['fish', 'beans', 'wg1', 'wg2', 'burger', 'fries', 'cake', 'stew']
    const recipes = lib.map((id) => recipe(id))
    const b = ctx(
      { fish: 7, beans: 7, wg1: 7, wg2: 7, burger: 3, fries: 3, cake: 2, stew: 4 },
      { fish: { fishGrams: 100, vegetableGrams: 200 }, beans: { pulseGrams: 150, vegetableGrams: 200 }, wg1: { wholegrainGrams: 100, vegetableGrams: 200 }, wg2: { wholegrainGrams: 100, vegetableGrams: 200 }, burger: { meatGrams: 150 }, fries: {}, cake: {}, stew: { meatGrams: 200 } },
    )
    const plan = onlyFree([1, 2, 3, 4, 5])
    const withBalance = fillMyWeek(input({ recipes, plan, dayProfiles: allNormal, balance: b })).plan
    const without = fillMyWeek(input({ recipes, plan, dayProfiles: allNormal })).plan
    const v = (p: WeekPlan) => weekValue(p.days, b).value
    expect(v(withBalance)).toBeGreaterThan(v(without))
    const picked = withBalance.days.map((d) => d.recipeId).filter(Boolean)
    expect(picked).toEqual(expect.arrayContaining(['fish', 'beans', 'wg1', 'wg2']))
    expect(weekValue(withBalance.days, b).met).toEqual(expect.arrayContaining(['fish', 'pulses', 'wholegrain', 'meat']))
  })
})

// ---------- swap ----------

describe('proposeSwap', () => {
  const week = (...ids: string[]): WeekPlan => ({ weekStart: 'w', days: ids.map((id, i) => ({ weekday: (i + 1) as Weekday, recipeId: id, status: 'planned' as const })) })
  const lib = ['pizza', 'burger', 'fries', 'tacos', 'salad'].map((id) => recipe(id))
  const b = ctx({ pizza: 2, burger: 3, fries: 3, tacos: 8, salad: 9 }, { tacos: { fishGrams: 100 } })

  it('in a Rich week: one swap with scores to one decimal', () => {
    const s = proposeSwap(input({ recipes: lib, plan: week('pizza', 'burger', 'fries', 'x1', 'x2', 'x3', 'x4'), dayProfiles: allNormal, balance: b }), [1, 2, 3])
    expect(s).toBeDefined()
    expect(s!.fromRecipeId).toBe('pizza')
    expect(s!.weekday).toBe(1)
    expect(s!.scoreAfter).toBeGreaterThan(s!.scoreBefore)
    expect(s!.scoreBefore).toBe(2.7)
    expect(Number.isInteger(s!.scoreAfter * 10)).toBe(true)
  })
  it('returns nothing without balance, in a fine week, or when a free day exists and no check is the issue', () => {
    const rich = week('pizza', 'burger', 'fries')
    expect(proposeSwap(input({ recipes: lib, plan: rich, dayProfiles: allNormal }), [1, 2, 3])).toBeUndefined()
    const fine = week('tacos', 'salad', 'tacos2')
    expect(proposeSwap(input({ recipes: lib, plan: fine, dayProfiles: allNormal, balance: ctx({ tacos: 8, salad: 9, tacos2: 8 }) }), [1, 2, 3])).toBeUndefined()
  })
  it('with an open check and no free day it may swap; with a free day it does not', () => {
    const bb = ctx({ a: 6, b: 6, c: 6, fish: 6 }, { fish: { fishGrams: 100 } })
    const full = { ...onlyFree([], ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((w, i) => ({ weekday: w, recipeId: ['a', 'b', 'c', 'a1', 'a2', 'a3', 'a4'][i], status: 'planned' as const }))) }
    const s = proposeSwap(input({ recipes: [recipe('fish')], plan: full, dayProfiles: allNormal, balance: bb }), [2])
    expect(s).toMatchObject({ weekday: 2, toRecipeId: 'fish' })
    const withFree = { ...full, days: full.days.map((d) => (d.weekday === 7 ? { weekday: 7 as Weekday, status: 'planned' as const } : d)) }
    expect(proposeSwap(input({ recipes: [recipe('fish')], plan: withFree, dayProfiles: allNormal, balance: bb }), [2])).toBeUndefined()
  })
  it('respects effort fit and earlier dismissals; the next call offers the next best', () => {
    const plan = week('pizza', 'burger', 'fries')
    const slowTacos = [recipe('tacos', 'slow'), recipe('salad', 'quick')]
    const busy = [{ weekday: 1 as Weekday, timeBudget: 'quick' as const }, normalDay(2), normalDay(3)]
    const base = input({ recipes: slowTacos, plan, dayProfiles: busy, balance: b })
    const first = proposeSwap(base, [1])!
    expect(first.toRecipeId).toBe('salad') // tacos is too slow for the busy Monday
    const fb: SuggestionFeedback[] = [{ id: 'f', weekStart: 'w', weekday: 1, recipeId: 'salad', outcome: 'dismissed' }]
    expect(proposeSwap({ ...base, feedback: fb }, [1])).toBeUndefined()
    const second = proposeSwap({ ...base, feedback: fb, recipes: [...slowTacos, recipe('tacos2', 'quick')], balance: ctx({ pizza: 2, burger: 3, fries: 3, tacos: 8, salad: 9, tacos2: 7 }) }, [1])
    expect(second?.toRecipeId).toBe('tacos2')
  })
  it('never proposes a recipe already in the week or a cooked/skipped/free day', () => {
    const plan: WeekPlan = { weekStart: 'w', days: [{ weekday: 1, recipeId: 'pizza', status: 'cooked' }, { weekday: 2, recipeId: 'burger', status: 'planned' }, { weekday: 3, recipeId: 'fries', status: 'planned' }] }
    const s = proposeSwap(input({ recipes: lib, plan, dayProfiles: allNormal, balance: b }), [1, 2, 3])
    expect(s!.weekday).toBe(2)
    expect(['pizza', 'burger', 'fries']).not.toContain(s!.toRecipeId)
  })
})

// ---------- rotation gaps ----------

describe('rotationGaps', () => {
  const slots = [slot(1, ['a', 'b']), slot(2, ['c']), slot(3, ['d', 'e'])]
  const b = ctx({ a: 3, b: 4, c: 9, d: 3 }, { a: { meatGrams: 100 }, c: { wholegrainGrams: 80 } })
  it('per weekday split, whole-list Rich, and what the favourites cannot provide', () => {
    const g = rotationGaps(slots, b)
    expect(g.perWeekday[0]).toMatchObject({ weekday: 1, split: { light: 0, medium: 0, rich: 2 }, unlabelled: 0, allRich: true })
    expect(g.perWeekday[1]).toMatchObject({ split: { light: 1, medium: 0, rich: 0 }, allRich: false })
    expect(g.perWeekday[2]).toMatchObject({ split: { light: 0, medium: 0, rich: 1 }, unlabelled: 1, allRich: false })
    expect(g.missing).toEqual(['fish', 'pulses']) // wholegrain is provided by c
  })
  it('names nothing without data, and skips checks that are switched off', () => {
    expect(rotationGaps(slots, ctx({})).missing).toEqual([])
    expect(rotationGaps(slots, ctx({ a: 3, b: 4, c: 9, d: 3 }, {}, ['fish', 'pulses'])).missing).toEqual(['wholegrain'])
  })
})
