import { describe, expect, it } from 'vitest'
import { DEFAULT_TIME_BUDGETS, type Effort, type IngredientLine, type Recipe, type SuggestionFeedback, type Weekday, type WeekPlan } from '../db/types'
import { bestDayForRecipe, fillMyWeek, pantryMatch, REASON_KEYS, suggestForFreeDays, type SuggestInput } from './suggest'

const recipe = (id: string, effort: Effort = 'normal', tags: Recipe['tags'] = {}): Recipe => ({
  id, title: id, steps: [], sourceType: 'manual', tags: { effort, ...tags },
})
const line = (recipeId: string, itemId?: string, n = 0): IngredientLine => ({
  id: `${recipeId}-${n}-${itemId}`, recipeId, rawText: itemId ?? 'x', itemId,
})
const emptyPlan = (): WeekPlan => ({
  weekStart: 'w',
  days: ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((weekday) => ({ weekday, status: 'planned' as const })),
})
const input = (over: Partial<SuggestInput> = {}): SuggestInput => ({
  recipes: [], lines: [], inStock: new Set(), isPerishable: () => false, dayProfiles: [], plan: emptyPlan(), now: 1e12, ...over,
})

describe('pantryMatch', () => {
  it('counts in-stock lines; unmatched lines count as missing', () => {
    const lines = [line('r', 'a'), line('r', 'b'), line('r', undefined, 1), line('r', 'c')]
    expect(pantryMatch(lines, new Set(['a', 'c']))).toEqual({ have: 2, total: 4 })
    expect(pantryMatch([], new Set())).toEqual({ have: 0, total: 0 })
  })
})

describe('default time budgets', () => {
  it('without DayProfile rows: Mon-Thu quick, Fri normal, Sat-Sun slow', () => {
    expect(DEFAULT_TIME_BUDGETS).toEqual({ 1: 'quick', 2: 'quick', 3: 'quick', 4: 'quick', 5: 'normal', 6: 'slow', 7: 'slow' })
    const slow = bestDayForRecipe(input({ recipes: [recipe('s', 'slow')] }), 's')!
    expect([6, 7]).toContain(slow.weekday)
    const quick = bestDayForRecipe(input({ recipes: [recipe('q', 'quick')] }), 'q')!
    expect([1, 2, 3, 4]).toContain(quick.weekday)
  })
})

describe('scoring factors', () => {
  const busy = ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((weekday) => ({ weekday, timeBudget: weekday === 3 ? ('quick' as const) : ('normal' as const) }))
  it('prefers a quick recipe on a busy day, with a quick reason key and weekday param', () => {
    const s = bestDayForRecipe(input({ recipes: [recipe('q', 'quick')], dayProfiles: busy }), 'q')!
    expect(s.weekday).toBe(3)
    expect(s.reason).toEqual({ key: 'reason.quickForBusyDay', params: { weekday: 3 } })
    const slow = bestDayForRecipe(input({ recipes: [recipe('s', 'slow')], dayProfiles: busy }), 's')!
    expect(slow.weekday).not.toBe(3)
  })
  it('lets a slow-cooker recipe fit a busy day, with a hands-off reason', () => {
    const chili = recipe('c', 'slow', { device: 'slowCooker' })
    const s = bestDayForRecipe(input({ recipes: [chili], dayProfiles: busy }), 'c')!
    expect(s.weekday).toBe(3)
    expect(s.reason).toEqual({ key: 'reason.handsOffBusyDay', params: { weekday: 3 } })
  })
  it('avoids the same main ingredient on a neighbouring day', () => {
    const plan = emptyPlan()
    plan.days[3] = { weekday: 4, recipeId: 'chicken1', status: 'planned' }
    const rs = [recipe('chicken1', 'normal', { mainIngredient: 'chicken' }), recipe('chicken2', 'normal', { mainIngredient: 'chicken' })]
    const s = bestDayForRecipe(input({ recipes: rs, plan }), 'chicken2')!
    expect([3, 5]).not.toContain(s.weekday)
  })
  it('prefers the recipe that needs less shopping', () => {
    const rs = [recipe('a'), recipe('b')]
    const lines = [line('a', 'x'), line('a', 'y'), line('b', 'x'), line('b', 'z')]
    const out = suggestForFreeDays(input({ recipes: rs, lines, inStock: new Set(['x', 'y']), plan: { weekStart: 'w', days: [{ weekday: 1, status: 'planned' }] } }))
    expect(out[0].recipeId).toBe('a')
    expect(out[0].reason.key).toBe('reason.mostlyAtHome')
    expect(out[0].reason.params).toEqual({ have: 2, total: 2 })
  })
  it('with no history ignores time since cooked, habit and sharing; with history they count', () => {
    const rs = [recipe('a'), recipe('b')]
    const plan: WeekPlan = { weekStart: 'w', days: [{ weekday: 2, status: 'planned' }] }
    const none = suggestForFreeDays(input({ recipes: rs, plan }))
    expect(none[0].recipeId).toBe('a') // tie: first wins, nothing else differentiates
    const withHistory = suggestForFreeDays(input({ recipes: rs, plan, lastCooked: { a: 1e12 - 86_400_000, b: 1e12 - 40 * 86_400_000 } }))
    expect(withHistory[0].recipeId).toBe('b')
    expect(withHistory[0].reason.key).toBe('reason.notCookedLately')
  })
  it('dismissals lower the recipe-and-weekday pairing, accepts raise it', () => {
    const fb = (outcome: SuggestionFeedback['outcome'], recipeId: string, weekday: Weekday): SuggestionFeedback => ({
      id: `${recipeId}${outcome}`, weekStart: 'w', weekday, recipeId, outcome,
    })
    const base = input({ recipes: [recipe('a')], feedback: [fb('dismissed', 'a', 2), fb('dismissed', 'a', 2), fb('accepted', 'a', 5)] })
    const s = bestDayForRecipe(base, 'a')!
    expect(s.weekday).toBe(5)
    expect(s.reason.key).toBe('reason.oftenAccepted')
  })
  it('skips and swaps lower the pairing like dismissals do', () => {
    const fb = (outcome: SuggestionFeedback['outcome'], weekday: Weekday): SuggestionFeedback => ({ id: `${outcome}${weekday}`, weekStart: 'w', weekday, recipeId: 'a', outcome })
    const plain = bestDayForRecipe(input({ recipes: [recipe('a')] }), 'a')!
    const penalised = bestDayForRecipe(input({ recipes: [recipe('a')], feedback: [fb('skipped', plain.weekday), fb('swapped', plain.weekday)] }), 'a')!
    expect(penalised.weekday).not.toBe(plain.weekday)
  })
  it('rewards sharing a perishable with another planned recipe', () => {
    const plan = emptyPlan()
    plan.days[0] = { weekday: 1, recipeId: 'p', status: 'planned' }
    const rs = [recipe('p'), recipe('c')]
    const lines = [line('p', 'spinach'), line('c', 'spinach'), line('c', 'rice')]
    const s = suggestForFreeDays(input({ recipes: rs, lines, plan, isPerishable: (i) => i === 'spinach', feedback: [{ id: 'f', weekStart: 'w', weekday: 6, recipeId: 'zz', outcome: 'accepted' }] }))
    expect(s[0].reason).toEqual({ key: 'reason.usesUpShared', params: { itemId: 'spinach', weekday: 1 } })
  })
  it('only emits known reason keys', () => {
    const rs = [recipe('a', 'quick'), recipe('b')]
    for (const s of suggestForFreeDays(input({ recipes: rs }))) expect(REASON_KEYS).toContain(s.reason.key)
  })
})

describe('suggestForFreeDays / fillMyWeek', () => {
  it('never repeats a recipe in a week, nor one already planned; extra days stay free', () => {
    const plan = emptyPlan()
    plan.days[0] = { weekday: 1, recipeId: 'a', status: 'planned' }
    const out = suggestForFreeDays(input({ recipes: [recipe('a'), recipe('b'), recipe('c')], plan }))
    expect(out.map((s) => s.recipeId).sort()).toEqual(['b', 'c'])
    expect(out).toHaveLength(2) // 6 free days, 2 spare recipes
    expect(new Set(out.map((s) => s.weekday)).size).toBe(2)
  })
  it('does not treat skipped days as free', () => {
    const plan = emptyPlan()
    plan.days = plan.days.map((d) => (d.weekday <= 6 ? { ...d, status: 'skipped' as const } : d))
    const out = suggestForFreeDays(input({ recipes: [recipe('a'), recipe('b')], plan }))
    expect(out.map((s) => s.weekday)).toEqual([7])
  })
  it('fillMyWeek fills every free day and keeps user-placed days untouched', () => {
    const plan = emptyPlan()
    plan.days[2] = { weekday: 3, recipeId: 'mine', status: 'planned' }
    plan.days[4] = { weekday: 5, status: 'skipped' }
    const rs = ['mine', 'a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => recipe(id))
    const { plan: out, added } = fillMyWeek(input({ recipes: rs, plan }))
    expect(out.days.find((d) => d.weekday === 3)).toEqual(plan.days[2])
    expect(out.days.find((d) => d.weekday === 5)).toEqual(plan.days[4])
    expect(out.days.filter((d) => d.recipeId).length).toBe(6)
    expect(added).toHaveLength(5)
    const ids = out.days.map((d) => d.recipeId).filter(Boolean)
    expect(new Set(ids).size).toBe(ids.length)
    expect(plan.days[0].recipeId).toBeUndefined() // input untouched
  })
})

describe('performance', () => {
  it('scores 200 recipes x 7 days well under 200 ms', () => {
    const efforts: Effort[] = ['quick', 'normal', 'slow']
    const mains = ['chicken', 'beef', 'tofu', 'fish', 'pasta']
    const recipes = Array.from({ length: 200 }, (_, i) => recipe(`r${i}`, efforts[i % 3], { mainIngredient: mains[i % 5], dishType: `d${i % 7}` }))
    const lines = recipes.flatMap((r, i) => Array.from({ length: 9 }, (_, k) => line(r.id, `item${(i * 7 + k) % 80}`, k)))
    const inStock = new Set(Array.from({ length: 40 }, (_, i) => `item${i}`))
    const lastCooked = Object.fromEntries(recipes.slice(0, 100).map((r, i) => [r.id, 1e12 - i * 86_400_000]))
    const args = input({ recipes, lines, inStock, lastCooked, isPerishable: (id) => Number(id.slice(4)) % 3 === 0 })
    const t0 = performance.now()
    const out = suggestForFreeDays(args)
    const ms = performance.now() - t0
    expect(out).toHaveLength(7)
    expect(ms).toBeLessThan(200)
  })
})

describe('weeks and history inputs', () => {
  const tagged = (id: string, main: string) => recipe(id, 'normal', { mainIngredient: main })
  const dayWith = (weekday: Weekday, recipeId: string) => ({ weekday, recipeId, status: 'planned' as const })
  const planWith = (...days: ReturnType<typeof dayWith>[]): WeekPlan => ({
    weekStart: 'w',
    days: ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((w) => days.find((d) => d.weekday === w) ?? { weekday: w, status: 'planned' as const }),
  })
  const fbk = (outcome: SuggestionFeedback['outcome'], recipeId: string, weekday: Weekday): SuggestionFeedback => ({ id: `${outcome}${weekday}${Math.random()}`, weekStart: 'w', weekday, recipeId, outcome })
  const flat = ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).map((weekday) => ({ weekday, timeBudget: 'normal' as const }))

  it('farWeek ignores pantry and never names pantry, shared or habit reasons', () => {
    const lines = [line('a', 'x'), line('b', 'y')]
    const base = input({ recipes: [recipe('a'), recipe('b')], lines, inStock: new Set(['x']), dayProfiles: flat })
    expect(bestDayForRecipe(base, 'a')!.score).toBeGreaterThan(bestDayForRecipe(base, 'b')!.score)
    const far = { ...base, farWeek: true }
    expect(bestDayForRecipe(far, 'a')!.score).toBeCloseTo(bestDayForRecipe(far, 'b')!.score)
    const fb = [fbk('accepted', 'a', 2)]
    for (const s of suggestForFreeDays({ ...far, feedback: fb, cookedOnWeekday: { 'a:2': 3 } })) {
      expect(['reason.mostlyAtHome', 'reason.usesUpShared', 'reason.oftenAccepted']).not.toContain(s.reason.key)
    }
  })
  it('farWeek: time since cooked still counts, Fill my week places no leftovers', () => {
    const day = 86_400_000
    const i = input({ recipes: [recipe('old'), recipe('new')], dayProfiles: flat, farWeek: true, lastCooked: { old: 1e12 - 40 * day, new: 1e12 - 2 * day } })
    expect(bestDayForRecipe(i, 'old')!.score).toBeGreaterThan(bestDayForRecipe(i, 'new')!.score)
    const lo = { id: 'l1', batchId: 'b1', title: 'Lasagne', place: 'fridge' as const, portionsLeft: 2, cookedOn: '2026-12-14', storedOn: '2026-12-14',
      eatBy: '2026-12-16', guidanceEatBy: '2026-12-16', eatByOrigin: 'guidance' as const }
    const withLo = { ...i, plan: { ...i.plan, weekStart: '2026-12-14' }, leftovers: { locale: 'de-DE', today: '2026-12-14', leftovers: [lo] } }
    expect(fillMyWeek({ ...withLo, farWeek: false }).addedLeftovers).toHaveLength(1)
    expect(fillMyWeek(withLo).addedLeftovers).toEqual([])
  })
  it('Sunday-first week: Saturday and Sunday are not neighbours inside the week', () => {
    const recipes = [tagged('a', 'beef'), tagged('b', 'beef')]
    const plan = planWith(dayWith(7, 'a'))
    // Sunday-first: Sunday is day 0, Saturday day 6. b on Monday (day 1) is a neighbour of Sunday; b on Saturday is not.
    const sunFirst = input({ recipes, dayProfiles: flat, plan, firstWeekday: 7 })
    expect(bestDayForRecipe(sunFirst, 'b', [1])!.score).toBeLessThan(bestDayForRecipe(sunFirst, 'b', [6])!.score)
    // Monday-first: Saturday is a neighbour of Sunday (6 and 7), Monday is not.
    const monFirst = input({ recipes, dayProfiles: flat, plan })
    expect(bestDayForRecipe(monFirst, 'b', [6])!.score).toBeLessThan(bestDayForRecipe(monFirst, 'b', [1])!.score)
  })
  it('edges count as neighbours of the first and last day', () => {
    const recipes = [tagged('a', 'beef'), tagged('b', 'beef')]
    const i = input({ recipes, dayProfiles: flat, edges: { before: 'a', after: 'a' } })
    const mid = bestDayForRecipe(i, 'b', [3])!.score
    expect(bestDayForRecipe(i, 'b', [1])!.score).toBeLessThan(mid)
    expect(bestDayForRecipe(i, 'b', [7])!.score).toBeLessThan(mid)
    const sun = { ...i, firstWeekday: 7 as Weekday }
    expect(bestDayForRecipe(sun, 'b', [7])!.score).toBeLessThan(bestDayForRecipe(sun, 'b', [3])!.score)
    expect(bestDayForRecipe(sun, 'b', [1])!.score).toBeCloseTo(bestDayForRecipe(sun, 'b', [3])!.score)
    expect(bestDayForRecipe(sun, 'b', [6])!.score).toBeLessThan(bestDayForRecipe(sun, 'b', [3])!.score)
  })
  it('cookedOnWeekday raises Habit on that weekday, bounded', () => {
    const base = input({ recipes: [recipe('a')], dayProfiles: flat, lastCooked: { a: 1e12 } })
    const some = { ...base, cookedOnWeekday: { 'a:2': 2 } }
    expect(bestDayForRecipe(some, 'a', [2])!.score).toBeGreaterThan(bestDayForRecipe(some, 'a', [3])!.score)
    const lots = { ...base, cookedOnWeekday: { 'a:2': 50 }, feedback: [fbk('accepted', 'a', 2), fbk('accepted', 'a', 2)] }
    const s = bestDayForRecipe(lots, 'a', [2])!.score
    expect(s).toBeLessThanOrEqual(1)
    expect(s).toBeGreaterThan(bestDayForRecipe(some, 'a', [2])!.score)
  })
})

describe('days that are over (audit N7)', () => {
  const plan = { ...emptyPlan(), weekStart: '2026-12-14' } // Monday
  const saturday = (over: Partial<SuggestInput> = {}) => input({ plan, today: '2026-12-19', recipes: ['a', 'b', 'c'].map((id) => recipe(id, 'quick')), ...over })

  it('suggests and fills only from today on', () => {
    expect(suggestForFreeDays(saturday()).map((s) => s.weekday)).toEqual([6, 7])
    const filled = fillMyWeek(saturday())
    expect(filled.added.map((s) => s.weekday)).toEqual([6, 7])
    expect(filled.plan.days.filter((d) => d.recipeId).map((d) => d.weekday)).toEqual([6, 7])
  })
  it('best day never names a day that is over, and names none when no day is left', () => {
    expect([6, 7]).toContain(bestDayForRecipe(saturday(), 'a')!.weekday)
    expect(bestDayForRecipe(saturday(), 'a', [1, 2, 3, 4, 5])).toBeUndefined()
  })
  it('counts the days in the order of the week (Sunday first)', () => {
    const sunday = saturday({ plan: { ...emptyPlan(), weekStart: '2026-12-13' }, firstWeekday: 7, today: '2026-12-18' })
    expect(suggestForFreeDays(sunday).map((s) => s.weekday)).toEqual([5, 6])
  })
  it('an upcoming week is unchanged', () => {
    expect(suggestForFreeDays(saturday({ plan: { ...emptyPlan(), weekStart: '2026-12-21' } }))).toHaveLength(3)
  })
})
