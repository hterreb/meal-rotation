// On-device suggestion scoring (spec §7). Pure; no network, no Dexie, no React.
import { DEFAULT_TIME_BUDGETS } from '../db/types'
import { addDays, isFreeDay } from './rotation'
import { round1, weekValue, type BalanceInput } from './balance'
import { useItUp, type LeftoverSuggestion, type UseItUpInput } from './leftovers'
import type {
  DateKey,
  BalanceCheck, Effort, IngredientLine, PlannedDay, Recipe, SuggestionFeedback, TimeBudget, Weekday, WeekPlan,
} from '../db/types'

const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7]

/** Factor weights. They are tuned in beta. */
// ponytail: plain constants, no config layer until beta data says which ones matter
export const WEIGHTS = {
  effort: 3,
  pantry: 2.5,
  habit: 2,
  variety: 1.5,
  shared: 2,
  time: 1,
  balance: 1.5,
} as const

export type Factor = keyof typeof WEIGHTS

/** Every i18n key a suggestion reason can carry. */
export const REASON_KEYS = [
  'reason.quickForBusyDay', // params: { weekday }
  'reason.handsOffBusyDay', // params: { weekday } (slow cooker on a busy day)
  'reason.fitsTimeBudget', // params: { weekday }
  'reason.mostlyAtHome', // params: { have, total }
  'reason.usesUpShared', // params: { itemId, weekday } (weekday of the other planned recipe)
  'reason.notCookedLately', // params: { days } (days since last cooked; 0 = never)
  'reason.oftenAccepted', // params: { weekday }
  'reason.variesNeighbours', // params: { weekday }
  'reason.goodFit', // params: {}
  'reason.addsFish', // params: {} (balance, nutrition spec §8)
  'reason.addsPulses', // params: {}
  'reason.addsVegetables', // params: {}
  'reason.addsWholegrain', // params: {}
  'reason.addsVariety', // params: {}
  'reason.lighterThanWeek', // params: {}
] as const
export type ReasonKey = (typeof REASON_KEYS)[number]

export interface Reason {
  key: ReasonKey
  params: Record<string, string | number>
}

export interface Suggestion {
  recipeId: string
  weekday: Weekday
  /** 0..1 */
  score: number
  reason: Reason
}

export interface SuggestInput {
  /** Candidates: the whole library. */
  recipes: readonly Recipe[]
  /** Ingredient lines of all recipes. */
  lines: readonly IngredientLine[]
  /** Item ids currently in stock. */
  inStock: ReadonlySet<string>
  isPerishable: (itemId: string) => boolean
  /** Time budget per weekday; missing days use DEFAULT_TIME_BUDGETS. */
  dayProfiles: ReadonlyArray<{ weekday: Weekday; timeBudget: TimeBudget }>
  /** The week being planned. */
  plan: WeekPlan
  /** Epoch ms of the last time each recipe was cooked. */
  lastCooked?: Readonly<Record<string, number>>
  feedback?: readonly SuggestionFeedback[]
  /** Epoch ms; injectable for tests. */
  now?: number
  /** Open leftovers for Fill my week. Without it no leftovers are placed. */
  leftovers?: Omit<UseItUpInput, 'plan'>
  /** A week that is not the current or next one: only effort fit, variety and time since cooked count. Fill my week places no leftovers. */
  farWeek?: boolean
  /** First day of the locale's week (default 1 = Monday). Neighbouring days follow this order. */
  firstWeekday?: Weekday
  /** Days of the week on show before this date are over: nothing is suggested for them. */
  today?: DateKey
  /** RecipeIds on the day before the week's first day and the day after its last day; they count as neighbours for variety. */
  edges?: { before?: string; after?: string }
  /** How often each recipe was cooked on a weekday (history), keyed `${recipeId}:${weekday}`. Feeds Habit next to the feedback signal. */
  cookedOnWeekday?: Readonly<Record<string, number>>
  /** Nutrition context (spec §8). Without it there is no balance factor and everything stays as before. */
  balance?: BalanceInput
}

// ---------- pantry match ----------

/** "7 of 9 at home": ingredient lines whose item is in stock, against all lines. Unmatched lines count as missing. */
export function pantryMatch(
  lines: readonly Pick<IngredientLine, 'itemId'>[],
  pantry: ReadonlySet<string>,
): { have: number; total: number } {
  let have = 0
  for (const l of lines) if (l.itemId && pantry.has(l.itemId)) have++
  return { have, total: lines.length }
}

// ---------- prepared context ----------

interface Prepared {
  input: SuggestInput
  byId: Map<string, Recipe>
  linesBy: Map<string, IngredientLine[]>
  perishables: Map<string, Set<string>>
  budget: Map<Weekday, TimeBudget>
  hasHistory: boolean
  feedbackBy: Map<string, number> // `${recipeId}:${weekday}` -> net signal
  now: number
}

const FEEDBACK_VALUE = { accepted: 1, dismissed: -1, replaced: -0.5, skipped: -0.75, swapped: -0.5 } as const

function prepare(input: SuggestInput): Prepared {
  const byId = new Map(input.recipes.map((r) => [r.id, r]))
  const linesBy = new Map<string, IngredientLine[]>()
  for (const l of input.lines) {
    const arr = linesBy.get(l.recipeId)
    if (arr) arr.push(l)
    else linesBy.set(l.recipeId, [l])
  }
  const perishables = new Map<string, Set<string>>()
  for (const [rid, ls] of linesBy) {
    const set = new Set<string>()
    for (const l of ls) if (l.itemId && input.isPerishable(l.itemId)) set.add(l.itemId)
    perishables.set(rid, set)
  }
  const feedbackBy = new Map<string, number>()
  for (const f of input.feedback ?? []) {
    const k = `${f.recipeId}:${f.weekday}`
    feedbackBy.set(k, (feedbackBy.get(k) ?? 0) + FEEDBACK_VALUE[f.outcome])
  }
  return {
    input,
    byId,
    linesBy,
    perishables,
    budget: new Map(input.dayProfiles.map((p) => [p.weekday, p.timeBudget])),
    hasHistory:
      (input.feedback?.length ?? 0) > 0 ||
      Object.keys(input.lastCooked ?? {}).length > 0 ||
      Object.keys(input.cookedOnWeekday ?? {}).length > 0,
    feedbackBy,
    now: input.now ?? Date.now(),
  }
}

// ---------- factors (each 0..1) ----------

const RANK: Record<Effort, number> = { quick: 0, normal: 1, slow: 2 }

export function effortOf(r: Recipe): Effort {
  if (r.tags.effort) return r.tags.effort
  if (r.totalTime === undefined) return 'normal'
  return r.totalTime <= 30 ? 'quick' : r.totalTime >= 60 ? 'slow' : 'normal'
}

/** A slow cooker cooks unattended: its long total time fits any day, and it helps most on a busy one. */
const handsOff = (r: Recipe) => r.tags.device === 'slowCooker'

function effortFit(r: Recipe, budget: TimeBudget): number {
  if (handsOff(r)) return budget === 'quick' ? 1 : 0.9
  const diff = RANK[effortOf(r)] - RANK[budget]
  if (diff > 0) return 1 - 0.5 * diff // too long for the day
  return 1 + 0.1 * diff // easier than needed is fine, slightly less ideal
}

/** Planned (not skipped) recipes on the neighbouring days, with their weekday. */
function neighbours(p: Prepared, weekday: Weekday, plan: WeekPlan): Array<{ recipe: Recipe; weekday: Weekday }> {
  const out: Array<{ recipe: Recipe; weekday: Weekday }> = []
  const first = p.input.firstWeekday ?? 1
  const pos = (w: Weekday) => (w - first + 7) % 7 // 0..6 in the locale's week order
  const me = pos(weekday)
  for (const d of plan.days) {
    if (Math.abs(pos(d.weekday) - me) !== 1 || d.status === 'skipped' || !d.recipeId) continue
    const recipe = p.byId.get(d.recipeId)
    if (recipe) out.push({ recipe, weekday: d.weekday })
  }
  // Across the week boundary: the first day meets the day before the week, the last day meets the day after it.
  const edge = me === 0 ? p.input.edges?.before : me === 6 ? p.input.edges?.after : undefined
  const edgeRecipe = edge ? p.byId.get(edge) : undefined
  if (edgeRecipe) out.push({ recipe: edgeRecipe, weekday: me === 0 ? ((first === 1 ? 7 : first - 1) as Weekday) : first })
  return out
}

function varietyFit(r: Recipe, near: Array<{ recipe: Recipe }>): number {
  let clash = 0
  for (const { recipe: n } of near) {
    if (r.tags.mainIngredient && r.tags.mainIngredient === n.tags.mainIngredient) clash += 0.5
    if (r.tags.dishType && r.tags.dishType === n.tags.dishType) clash += 0.5
  }
  return Math.max(0, 1 - clash)
}

function pantryFit(p: Prepared, r: Recipe): { score: number; have: number; total: number } {
  const { have, total } = pantryMatch(p.linesBy.get(r.id) ?? [], p.input.inStock)
  return { score: total === 0 ? 0.5 : have / total, have, total }
}

/** Share of the recipe's perishable items that another planned recipe this week also uses. */
function sharedFit(p: Prepared, r: Recipe, weekday: Weekday, plan: WeekPlan): { score: number; itemId?: string; weekday?: number } {
  const mine = p.perishables.get(r.id)
  if (!mine || mine.size === 0) return { score: 0.5 }
  let shared = 0
  let first: { itemId: string; weekday: number } | undefined
  for (const item of mine) {
    for (const d of plan.days) {
      if (d.weekday === weekday || d.status === 'skipped' || !d.recipeId || d.recipeId === r.id) continue
      if (p.perishables.get(d.recipeId)?.has(item)) {
        shared++
        first ??= { itemId: item, weekday: d.weekday }
        break
      }
    }
  }
  return { score: shared / mine.size, ...first }
}

function timeFit(p: Prepared, r: Recipe): { score: number; days: number } {
  const last = p.input.lastCooked?.[r.id]
  if (last === undefined) return { score: 1, days: 0 }
  const days = Math.max(0, Math.floor((p.now - last) / 86_400_000))
  return { score: Math.min(days / 28, 1), days }
}

function habitFit(p: Prepared, r: Recipe, weekday: Weekday): number {
  const net = p.feedbackBy.get(`${r.id}:${weekday}`) ?? 0
  // History: each past cook on this weekday adds 0.125, at most 4 count (+0.5). Feedback moves it by 0.25 per net signal.
  const cooked = Math.min(4, p.input.cookedOnWeekday?.[`${r.id}:${weekday}`] ?? 0)
  return Math.min(1, Math.max(0, 0.5 + 0.25 * net + 0.125 * cooked))
}

/** Replace one day's content of a plan by a recipe, or by nothing. */
function placed(plan: WeekPlan, weekday: Weekday, recipeId?: string): PlannedDay[] {
  const day: PlannedDay = { weekday, ...(recipeId && { recipeId }), status: 'planned' }
  return plan.days.some((d) => d.weekday === weekday) ? plan.days.map((d) => (d.weekday === weekday ? day : d)) : [...plan.days, day]
}

const BALANCE_REASON: Partial<Record<BalanceCheck, ReasonKey>> = {
  fish: 'reason.addsFish', pulses: 'reason.addsPulses', vegetables: 'reason.addsVegetables', wholegrain: 'reason.addsWholegrain', variety: 'reason.addsVariety',
}

/**
 * Balance factor (0..1, 0.5 = no effect): what the recipe does to the week score and to the open checks when it takes `weekday`.
 * `reason` names the gain. A recipe that is too slow for the day gets at most 0.5: balance never makes it more attractive (spec §8).
 */
function balanceFit(b: BalanceInput, r: Recipe, weekday: Weekday, plan: WeekPlan, effort: number): { score: number; reason?: Reason } {
  const before = weekValue(placed(plan, weekday), b)
  const after = weekValue(placed(plan, weekday, r.id), b)
  const gain = Math.max(-1, Math.min(1, (after.avg - before.avg) / 1.5))
  const newly = after.met.filter((c) => !before.met.includes(c))
  const lost = before.met.filter((c) => !after.met.includes(c))
  const net = Math.max(-2, Math.min(2, newly.length - lost.length))
  const raw = Math.max(0, Math.min(1, 0.5 + 0.3 * gain + 0.2 * net))
  const score = effort < 1 ? Math.min(0.5, raw) : raw
  const key = newly.map((c) => BALANCE_REASON[c]).find((k) => k) ?? (gain > 0 ? 'reason.lighterThanWeek' : undefined)
  return { score, ...(key && { reason: { key, params: {} } }) }
}

// ---------- scoring ----------

function scoreOne(p: Prepared, r: Recipe, weekday: Weekday, plan: WeekPlan): Suggestion {
  const budget = p.budget.get(weekday) ?? DEFAULT_TIME_BUDGETS[weekday]
  const near = neighbours(p, weekday, plan)
  const far = p.input.farWeek === true
  const pantry = pantryFit(p, r)
  const f: Partial<Record<Factor, number>> = {
    effort: effortFit(r, budget),
    variety: varietyFit(r, near),
  }
  let shared: ReturnType<typeof sharedFit> | undefined
  let time: ReturnType<typeof timeFit> | undefined
  if (far) {
    time = timeFit(p, r)
    f.time = time.score
  } else {
    f.pantry = pantry.score
  }
  if (!far && p.hasHistory) {
    shared = sharedFit(p, r, weekday, plan)
    time = timeFit(p, r)
    f.shared = shared.score
    f.time = time.score
    f.habit = habitFit(p, r, weekday)
  }
  let balance: ReturnType<typeof balanceFit> | undefined
  if (p.input.balance) {
    balance = balanceFit(p.input.balance, r, weekday, plan, f.effort!)
    f.balance = balance.score
  }

  let sum = 0
  let weights = 0
  let best: Factor = 'effort'
  let bestVal = -1
  for (const k of Object.keys(f) as Factor[]) {
    const v = f[k]!
    sum += WEIGHTS[k] * v
    weights += WEIGHTS[k]
    // The strongest factor adds most to the score above neutral (0.5). Factors that say nothing do not compete:
    // effort only on a busy day with a quick or hands-off recipe, variety only when a neighbour exists.
    if (k === 'effort' && !(budget === 'quick' && (effortOf(r) === 'quick' || handsOff(r)))) continue
    if (k === 'variety' && near.length === 0) continue
    if (k === 'time' && time!.days === 0) continue // never cooked: no "not cooked lately" claim
    if (k === 'balance' && !balance!.reason) continue // no gain to name
    const contribution = WEIGHTS[k] * (v - 0.5)
    if (contribution > bestVal) {
      bestVal = contribution
      best = k
    }
  }

  let reason: Reason =
    f.effort! >= 1 ? { key: 'reason.fitsTimeBudget', params: { weekday } } : { key: 'reason.goodFit', params: {} }
  if (bestVal > 0) {
    switch (best) {
      case 'effort':
        reason = {
          key: budget !== 'quick' ? 'reason.fitsTimeBudget' : handsOff(r) ? 'reason.handsOffBusyDay' : effortOf(r) === 'quick' ? 'reason.quickForBusyDay' : 'reason.fitsTimeBudget',
          params: { weekday },
        }
        break
      case 'pantry':
        reason = { key: 'reason.mostlyAtHome', params: { have: pantry.have, total: pantry.total } }
        break
      case 'shared':
        reason = { key: 'reason.usesUpShared', params: { itemId: shared!.itemId!, weekday: shared!.weekday! } }
        break
      case 'time':
        reason = { key: 'reason.notCookedLately', params: { days: time!.days } }
        break
      case 'habit':
        reason = { key: 'reason.oftenAccepted', params: { weekday } }
        break
      case 'variety':
        reason = { key: 'reason.variesNeighbours', params: { weekday } }
        break
      case 'balance':
        if (balance!.reason) reason = balance!.reason
        break
    }
  }
  return { recipeId: r.id, weekday, score: sum / weights, reason }
}

// ---------- public API ----------

const isOver = (i: SuggestInput, weekday: Weekday): boolean => !!i.today && addDays(i.plan.weekStart, (weekday - (i.firstWeekday ?? 1) + 7) % 7) < i.today

function dayAt(plan: WeekPlan, weekday: Weekday): PlannedDay | undefined {
  return plan.days.find((d) => d.weekday === weekday)
}

function withRecipe(plan: WeekPlan, weekday: Weekday, recipeId: string): WeekPlan {
  const day: PlannedDay = { weekday, recipeId, status: 'planned' }
  return plan.days.some((d) => d.weekday === weekday)
    ? { ...plan, days: plan.days.map((d) => (d.weekday === weekday ? day : d)) }
    : { ...plan, days: [...plan.days, day] }
}

/**
 * Best recipe per free day. A recipe is used at most once, and never if the week already holds it.
 * Greedy: the best (recipe, day) pair is placed first, then scores are recomputed because the new card changes variety and sharing.
 * Days stay free when the library has no recipe left. Skipped days are not free.
 */
export function suggestForFreeDays(input: SuggestInput): Suggestion[] {
  const p = prepare(input)
  let plan = input.plan
  const used = new Set(plan.days.filter((d) => d.recipeId && d.status !== 'skipped').map((d) => d.recipeId!))
  const open = WEEKDAYS.filter((w) => isFreeDay(dayAt(plan, w)) && !isOver(input, w))
  const pool = input.recipes.filter((r) => !used.has(r.id))
  const out: Suggestion[] = []
  while (open.length > 0 && pool.length > 0) {
    let best: Suggestion | undefined
    for (const r of pool) {
      for (const w of open) {
        const s = scoreOne(p, r, w, plan)
        if (!best || s.score > best.score) best = s
      }
    }
    if (!best) break
    out.push(best)
    plan = withRecipe(plan, best.weekday, best.recipeId)
    open.splice(open.indexOf(best.weekday), 1)
    pool.splice(pool.findIndex((r) => r.id === best!.recipeId), 1)
  }
  return out.sort((a, b) => a.weekday - b.weekday)
}

/** Best weekday for one recipe, with its reason. `weekdays` limits the candidates (default: every day that is not skipped). Days that are over never count. */
export function bestDayForRecipe(input: SuggestInput, recipeId: string, weekdays?: readonly Weekday[]): Suggestion | undefined {
  const p = prepare(input)
  const recipe = p.byId.get(recipeId)
  if (!recipe) return undefined
  const plan: WeekPlan = {
    ...input.plan,
    days: input.plan.days.map((d) => (d.recipeId === recipeId ? { weekday: d.weekday, status: d.status } : d)),
  }
  const days = (weekdays ?? WEEKDAYS).filter((w) => dayAt(plan, w)?.status !== 'skipped' && !isOver(input, w))
  let best: Suggestion | undefined
  for (const w of days) {
    const s = scoreOne(p, recipe, w, plan)
    if (!best || s.score > best.score) best = s
  }
  return best
}

/**
 * Fill every free day: leftovers first (use-it-up suggestions that fit a free day, placed with all their portions), then recipes.
 * Days the user placed (or skipped) are never changed. Returns the new plan and what was added.
 */
export function fillMyWeek(input: SuggestInput): { plan: WeekPlan; added: Suggestion[]; addedLeftovers: LeftoverSuggestion[] } {
  let plan = input.plan
  const addedLeftovers = input.leftovers && !input.farWeek ? useItUp({ ...input.leftovers, plan }).filter((s) => s.kind === 'free') : []
  for (const s of addedLeftovers) {
    const day: PlannedDay = { weekday: s.weekday, leftoverId: s.leftoverId, portionsPlanned: s.portions, status: 'planned' }
    plan = { ...plan, days: plan.days.some((d) => d.weekday === s.weekday) ? plan.days.map((d) => (d.weekday === s.weekday ? day : d)) : [...plan.days, day] }
  }
  const added = suggestForFreeDays({ ...input, plan })
  for (const s of added) plan = withRecipe(plan, s.weekday, s.recipeId)
  return { plan, added, addedLeftovers }
}

// ---------- swap proposal (nutrition spec §8) ----------

export interface SwapProposal {
  weekday: Weekday
  fromRecipeId: string
  toRecipeId: string
  /** Week score before and after, to one decimal ("Week 6.3 to 7.2"): the average of the rated planned dinners. */
  scoreBefore: number
  scoreAfter: number
}

/**
 * At most one swap for a week that is Rich (score below 5) or has an open check and no free day. Without `input.balance` there is none.
 * `swappable`: the weekdays the caller allows (the caller leaves out cooked, fixed and past days). Candidates are library recipes not yet in the week.
 * The swap must raise the week (score plus checks) without lowering the score, must not be too slow for the day, and must not be a pairing the user
 * dismissed before. The best swap wins; ties go to the earlier weekday. A second proposal is for the caller to ask for after the first is answered:
 * a dismissal is recorded as SuggestionFeedback and removes that pairing from the next call.
 */
export function proposeSwap(input: SuggestInput, swappable: readonly Weekday[]): SwapProposal | undefined {
  const b = input.balance
  if (!b) return undefined
  const p = prepare(input)
  const plan = input.plan
  const now = weekValue(plan.days, b)
  const rated = plan.days.filter((d) => d.status !== 'skipped' && b.recipeIdOf(d) && b.ratingOf(b.recipeIdOf(d)!)).length
  const rich = rated >= 3 && round1(now.avg) < 5
  const noFreeDay = !WEEKDAYS.some((w) => isFreeDay(dayAt(plan, w)) && !isOver(input, w))
  if (!(rich || (now.open.length > 0 && noFreeDay))) return undefined
  const inWeek = new Set(plan.days.filter((d) => d.status !== 'skipped').map((d) => b.recipeIdOf(d)).filter((id): id is string => !!id))
  const dismissed = new Set((input.feedback ?? []).filter((f) => f.outcome === 'dismissed').map((f) => `${f.recipeId}:${f.weekday}`))
  let best: { swap: SwapProposal; value: number } | undefined
  for (const w of [...swappable].sort((x, y) => x - y)) {
    const day = dayAt(plan, w)
    if (!day?.recipeId || day.status !== 'planned') continue // free, skipped, cooked and leftover days are not swapped
    const budget = p.budget.get(w) ?? DEFAULT_TIME_BUDGETS[w]
    for (const r of input.recipes) {
      if (inWeek.has(r.id) || dismissed.has(`${r.id}:${w}`) || effortFit(r, budget) < 1) continue
      const after = weekValue(placed(plan, w, r.id), b)
      if (after.avg < now.avg - 1e-9 || after.value <= now.value + 1e-9) continue
      if (!best || after.value > best.value + 1e-9) {
        best = { value: after.value, swap: { weekday: w, fromRecipeId: day.recipeId, toRecipeId: r.id, scoreBefore: round1(now.avg), scoreAfter: round1(after.avg) } }
      }
    }
  }
  return best?.swap
}
