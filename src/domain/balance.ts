// Balance in suggestions and the rotation (nutrition spec §8). Pure; no network, no Dexie, no React.
// Every function takes the nutrition context as `BalanceInput`. Without it, callers keep their old behaviour.
import type { BalanceCheck, NutritionFacts, PlannedDay, Recipe, RotationSlot, Weekday, WeekPlan } from '../db/types'
import { balanceChecks, FISH_DINNER_G, PULSE_DINNER_G, WHOLEGRAIN_DINNER_G, type NutritionLabel, type Rating } from './nutrition'
import { proposeWeek, WEEKDAYS } from './rotation'

export interface BalanceInput {
  /** The recipe a day serves (a leftover day: the leftover's recipe). */
  recipeIdOf: (d: PlannedDay) => string | undefined
  ratingOf: (recipeId: string) => Rating | undefined
  factsOf: (recipeId: string) => NutritionFacts | undefined
  recipeOf: (recipeId: string) => Pick<Recipe, 'tags'> | undefined
  checksOff: readonly BalanceCheck[]
}

/** An unrated dinner counts as this score when a search compares weeks, so that no-data recipes are neither favoured nor punished. */
export const NEUTRAL_SCORE = 5
/** A check met is worth this many score points when two weeks are compared. */
// ponytail: one number, not tuned; a one-dinner swap moves the average by 1.4 at most, so one check outweighs a small score change.
export const CHECK_WEIGHT = 0.5
const EPS = 1e-9
const MAX_PASSES = 3 // ponytail: ceiling of the coordinate ascent in balancedProposal; 7 days x 3 passes is enough in practice

export const round1 = (n: number): number => Math.round(n * 10) / 10

export interface WeekValue {
  /** Average score of the planned dinners, unrounded. NEUTRAL_SCORE when there is none. */
  avg: number
  met: BalanceCheck[]
  open: BalanceCheck[]
  /** avg plus CHECK_WEIGHT per check met. The thing the searches maximise. */
  value: number
}

/** The score and checks of a week. `unratedAs`: score for dinners without a rating (default: they are left out, as in the week score). */
export function weekValue(days: readonly PlannedDay[], b: BalanceInput, unratedAs?: number): WeekValue {
  const scores: number[] = []
  for (const d of days) {
    if (d.status === 'skipped') continue
    const id = b.recipeIdOf(d)
    if (!id) continue
    const r = b.ratingOf(id)
    if (r) scores.push(r.score)
    else if (unratedAs !== undefined) scores.push(unratedAs)
  }
  const avg = scores.length === 0 ? NEUTRAL_SCORE : scores.reduce((s, x) => s + x, 0) / scores.length
  const checks = balanceChecks({ days, recipeIdOf: b.recipeIdOf, factsOf: b.factsOf, recipeOf: b.recipeOf, checksOff: b.checksOff })
  const met = checks.filter((c) => c.met).map((c) => c.check)
  return { avg, met, open: checks.filter((c) => !c.met).map((c) => c.check), value: avg + CHECK_WEIGHT * met.length }
}

// ---------- balanced order (§8) ----------

/** The favourites of a slot that have not had their turn in the current round: from the pointer to the end of the list, minus those served out of turn. */
export function roundPool(slot: RotationSlot): string[] {
  const n = slot.recipeIds.length
  if (n === 0) return []
  const at = ((slot.nextIndex % n) + n) % n
  const out = new Set(slot.servedOutOfTurn ?? [])
  return slot.recipeIds.slice(at).filter((id) => !out.has(id))
}

/**
 * proposeWeek, but each weekday that is not in `fixed` may take any favourite that has not had its turn this round, so that the seven days
 * together give the best week (score plus checks). A day moves only when that is strictly better; otherwise the list order stands.
 * `moved` = the weekdays that differ from proposeWeek. closeWeek and servedOutOfTurn need no change: a recipe served ahead of the pointer is
 * "served out of turn" and skips its own turn later.
 */
export function balancedProposal(
  slots: readonly RotationSlot[],
  weekStart: string,
  fixed: readonly PlannedDay[],
  b: BalanceInput,
): { plan: WeekPlan; moved: Weekday[] } {
  const base = proposeWeek(slots, weekStart)
  const fixedBy = new Map(fixed.map((d) => [d.weekday, d]))
  const pick = new Map<Weekday, string | undefined>(base.days.map((d) => [d.weekday, d.recipeId]))
  const pools = new Map<Weekday, string[]>()
  for (const w of WEEKDAYS) {
    const slot = slots.find((s) => s.weekday === w)
    const def = pick.get(w)
    if (!slot || !def || fixedBy.has(w)) continue
    const pool = roundPool(slot)
    pools.set(w, pool.includes(def) ? pool : [def, ...pool])
  }
  const daysFor = (): PlannedDay[] => WEEKDAYS.map((w) => fixedBy.get(w) ?? { weekday: w, ...(pick.get(w) && { recipeId: pick.get(w) }), status: 'planned' as const })
  const valueNow = () => weekValue(daysFor(), b, NEUTRAL_SCORE).value
  const usedElsewhere = (w: Weekday, id: string) => daysFor().some((d) => d.weekday !== w && b.recipeIdOf(d) === id)

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false
    for (const w of WEEKDAYS) {
      const pool = pools.get(w)
      if (!pool || pool.length < 2) continue
      let best = pick.get(w)
      let bestValue = valueNow()
      for (const cand of pool) {
        if (cand === pick.get(w) || usedElsewhere(w, cand)) continue
        const was = pick.get(w)
        pick.set(w, cand)
        const v = valueNow()
        pick.set(w, was)
        if (v > bestValue + EPS) {
          best = cand
          bestValue = v
        }
      }
      if (best !== pick.get(w)) {
        pick.set(w, best)
        changed = true
      }
    }
    if (!changed) break
  }
  const moved = WEEKDAYS.filter((w) => pick.get(w) !== base.days.find((d) => d.weekday === w)?.recipeId)
  const days = base.days.map((d) => (moved.includes(d.weekday) ? { ...d, recipeId: pick.get(d.weekday)! } : d))
  return { plan: { ...base, days }, moved }
}

// ---------- gaps in the rotation (§8, §12) ----------

export type RotationGap = 'fish' | 'pulses' | 'wholegrain'

export interface WeekdayBalance {
  weekday: Weekday
  /** Recipes per label. */
  split: Record<NutritionLabel, number>
  /** Recipes of the list without a label. */
  unlabelled: number
  /** The whole list is Rich (and every recipe is labelled): balanced order cannot help (§12). */
  allRich: boolean
}

/**
 * For the Rotation view: per weekday the split of its list, and what the favourites cannot provide across all lists.
 * A gap is named only when at least one favourite has nutrition data and none of them provides it (a favourite without data is not counted).
 * A check that is switched off is not named.
 */
export function rotationGaps(slots: readonly RotationSlot[], b: Pick<BalanceInput, 'ratingOf' | 'factsOf' | 'checksOff'>): { perWeekday: WeekdayBalance[]; missing: RotationGap[] } {
  const perWeekday: WeekdayBalance[] = []
  const seen = new Set<string>()
  for (const w of WEEKDAYS) {
    const ids = slots.find((s) => s.weekday === w)?.recipeIds ?? []
    const split: Record<NutritionLabel, number> = { light: 0, medium: 0, rich: 0 }
    let unlabelled = 0
    for (const id of ids) {
      seen.add(id)
      const r = b.ratingOf(id)
      if (r) split[r.label]++
      else unlabelled++
    }
    perWeekday.push({ weekday: w, split, unlabelled, allRich: ids.length > 0 && unlabelled === 0 && split.rich === ids.length })
  }
  const facts = [...seen].map(b.factsOf).filter((f): f is NutritionFacts => !!f)
  const missing: RotationGap[] = []
  if (facts.length > 0) {
    const gaps: Array<[RotationGap, BalanceCheck, (f: NutritionFacts) => boolean]> = [
      ['fish', 'fish', (f) => f.fishGrams >= FISH_DINNER_G],
      ['pulses', 'pulses', (f) => f.pulseGrams >= PULSE_DINNER_G],
      ['wholegrain', 'wholegrain', (f) => f.wholegrainGrams >= WHOLEGRAIN_DINNER_G],
    ]
    for (const [gap, check, provides] of gaps) if (!b.checksOff.includes(check) && !facts.some(provides)) missing.push(gap)
  }
  return { perWeekday, missing }
}
