// Pure leftovers logic (leftovers spec §4-§9): storage profile, eat-by dates, states, order, planning, "use it up". No Dexie, no React.
import type { DateKey, IngredientLine, Leftover, Place, Recipe, Weekday, WeekPlan } from '../db/types'
import { WEEKDAYS, addDays, firstWeekday, isFreeDay } from './rotation'

// ---------- dates ----------

const toUtc = (key: DateKey) => {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: DateKey, to: DateKey): number => Math.round((toUtc(to) - toUtc(from)) / 86_400_000)

export const addMonths = (key: DateKey, n: number): DateKey => {
  const [y, m, d] = key.split('-').map(Number)
  const last = new Date(y, m + n, 0).getDate() // days in the target month
  const t = new Date(y, m - 1 + n, Math.min(d, last))
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}

/** Date of a weekday card in a week. */
function dateOf(weekStart: string, weekday: Weekday, locale: string): DateKey {
  return addDays(weekStart, (weekday - firstWeekday(locale) + 7) % 7)
}

// ---------- storage profile (§6) ----------

export interface StorageProfile {
  fridgeDays: 2 | 3 | 4
  riceDays: number
  thawedDays: number
  /** Quality only: frozen food stays safe; taste and texture drop. */
  freezerBestMonths: number
}

/** §6, decided 20 December 2026. Strict follows the UK, Normal Germany and Switzerland, Relaxed the United States. */
const PROFILES: Record<StorageProfile['fridgeDays'], StorageProfile> = {
  2: { fridgeDays: 2, riceDays: 1, thawedDays: 1, freezerBestMonths: 2 },
  3: { fridgeDays: 3, riceDays: 1, thawedDays: 2, freezerBestMonths: 3 },
  4: { fridgeDays: 4, riceDays: 3, thawedDays: 3, freezerBestMonths: 4 },
}

export const profileFor = (fridgeDays: StorageProfile['fridgeDays']): StorageProfile => PROFILES[fridgeDays]

/** Rows frozen before 20 December 2026 carry no month value; the rule then was 3 months. */
const OLD_FREEZER_MONTHS = 3

/** Catalog items that are cooked rice on the plate. leftovers.test.ts scans the catalog for new ones. */
const RICE_ITEMS = new Set(['rice', 'basmati', 'wild_rice', 'risotto_rice', 'brown_rice', 'pudding_rice', 'microwave_rice'])

/** Cooked rice among the ingredients. The recipe's own flag wins when set; otherwise any rice line counts (the shorter limit). */
export function isRiceDish(recipe: Pick<Recipe, 'containsCookedRice'> | undefined, lines: readonly Pick<IngredientLine, 'itemId'>[]): boolean {
  if (recipe?.containsCookedRice !== undefined) return recipe.containsCookedRice
  return lines.some((l) => !!l.itemId && RICE_ITEMS.has(l.itemId))
}

export type LimitSource = 'fridge' | 'rice' | 'thawed' | 'kitchen' | 'freezer'

export interface GuidanceCtx {
  rice?: boolean
  thawedOn?: DateKey
  recipe?: Pick<Recipe, 'roomTempDays'>
  profile: StorageProfile
}

/** The eat-by date the rules give, plus the rule it came from. Day 0 is the cooking day. The freezer has no eat-by date. */
export function guidanceEatBy(place: Place, cookedOn: DateKey, ctx: GuidanceCtx): { eatBy?: DateKey; source: LimitSource } {
  if (place === 'freezer') return { source: 'freezer' }
  if (place === 'kitchen') return { eatBy: addDays(cookedOn, ctx.recipe?.roomTempDays ?? 2), source: 'kitchen' }
  if (ctx.thawedOn) return { eatBy: addDays(ctx.thawedOn, ctx.profile.thawedDays), source: 'thawed' }
  return ctx.rice
    ? { eatBy: addDays(cookedOn, ctx.profile.riceDays), source: 'rice' }
    : { eatBy: addDays(cookedOn, ctx.profile.fridgeDays), source: 'fridge' }
}

/** Kitchen only for recipes that keep at room temperature (a typed name has none); freezer unless the recipe is marked "no". */
export function canStore(place: Place, recipe: Pick<Recipe, 'keepsAtRoomTemp' | 'freezable'> | undefined): boolean {
  if (place === 'kitchen') return !!recipe?.keepsAtRoomTemp
  if (place === 'freezer') return recipe?.freezable !== 'no'
  return true
}

// ---------- moves (§5) ----------

/** The date that counts: the user's own when set, earlier or later than the guidance (legal review, 19 December 2026). */
export const limitOf = (l: Pick<Leftover, 'eatBy'>): DateKey | undefined => l.eatBy

/** Places a leftover can move to today. None after the eat-by date. A thawed leftover never goes back to the freezer. */
export function allowedMoves(l: Leftover, today: DateKey, recipe?: Pick<Recipe, 'freezable'>): Place[] {
  const freezeOk = recipe?.freezable !== 'no'
  if (l.place === 'freezer') return ['fridge']
  const limit = limitOf(l)
  if (limit && today > limit) return []
  if (l.place === 'kitchen') return freezeOk ? ['fridge', 'freezer'] : ['fridge']
  return !l.thawedOn && freezeOk ? ['freezer'] : []
}

/** The leftover after a move. Throws when the move is not allowed. */
export function moveLeftover(l: Leftover, to: Place, today: DateKey, ctx: { profile: StorageProfile; rice?: boolean; recipe?: Pick<Recipe, 'freezable'> }): Leftover {
  if (!allowedMoves(l, today, ctx.recipe).includes(to)) throw new Error(`Cannot move from ${l.place} to ${to}`)
  const base = { ...l, place: to, storedOn: today }
  if (to === 'freezer') return { ...base, frozenOn: today, freezerBestMonths: ctx.profile.freezerBestMonths, eatBy: undefined, guidanceEatBy: undefined, eatByOrigin: 'guidance', rice: undefined }
  const thawed = l.place === 'freezer'
  const g = guidanceEatBy('fridge', l.cookedOn, { rice: ctx.rice, thawedOn: thawed ? today : undefined, profile: ctx.profile })
  return { ...base, thawedOn: thawed ? today : l.thawedOn, eatBy: g.eatBy, guidanceEatBy: g.eatBy, eatByOrigin: 'guidance', rice: g.source === 'rice' || undefined }
}

// ---------- state (§7) ----------

export type LeftoverStateName = 'fresh' | 'soon' | 'last' | 'past' | 'frozen'

/** Computed, never stored. daysLeft is unset in the freezer. */
export function leftoverState(l: Leftover, today: DateKey): { state: LeftoverStateName; daysLeft?: number; qualityDropped: boolean } {
  if (l.place === 'freezer') {
    const since = l.frozenOn ?? l.storedOn
    return { state: 'frozen', qualityDropped: today > addMonths(since, l.freezerBestMonths ?? OLD_FREEZER_MONTHS) }
  }
  const daysLeft = l.eatBy ? daysBetween(today, l.eatBy) : Infinity
  const state = daysLeft < 0 ? 'past' : daysLeft === 0 ? 'last' : daysLeft === 1 ? 'soon' : 'fresh'
  return { state, daysLeft, qualityDropped: false }
}

/**
 * Eat-next order. Fridge and kitchen by eat-by date, then older batch first. Past eat-by dates are earlier than today,
 * so they come first (they stay in the list with the Alert state), then the last day, then the rest. Freezer after, oldest batch first.
 */
export function sortEatNext(leftovers: readonly Leftover[]): Leftover[] {
  const frozen = (l: Leftover) => l.place === 'freezer'
  const byAge = (a: Leftover, b: Leftover) => a.cookedOn.localeCompare(b.cookedOn) || a.id.localeCompare(b.id)
  const open = leftovers.filter((l) => !frozen(l)).sort((a, b) => (a.eatBy ?? '9999').localeCompare(b.eatBy ?? '9999') || byAge(a, b))
  return [...open, ...leftovers.filter(frozen).sort(byAge)]
}

// ---------- the user's own date (§6) ----------

/** Any date, earlier or later than the guidance, with no confirmation (legal review). Planning and suggestions then use it. */
export function userEatBy(guidance: DateKey, chosen: DateKey): { eatBy: DateKey; origin: Leftover['eatByOrigin'] } {
  return { eatBy: chosen, origin: chosen === guidance ? 'guidance' : 'user' }
}

// ---------- planning (§8) ----------

/** Frozen: any date from today. Fridge and kitchen: today up to the eat-by date, the user's own date included. */
export function canPlanOn(l: Leftover, dateKey: DateKey, today: DateKey): boolean {
  if (dateKey < today) return false
  if (l.place === 'freezer') return true
  const limit = limitOf(l)
  return !!limit && limit >= today && dateKey <= limit
}

/** True when a frozen leftover is planned on tomorrow: the app shows "Move to the fridge" tonight. */
export function thawTonight(l: Leftover, plans: readonly WeekPlan[], today: DateKey, locale: string): boolean {
  if (l.place !== 'freezer') return false
  const tomorrow = addDays(today, 1)
  return plans.some((p) => p.days.some((d) => d.leftoverId === l.id && d.status === 'planned' && dateOf(p.weekStart, d.weekday, locale) === tomorrow))
}

// ---------- use it up (§9) ----------

/** Reason keys of a leftover suggestion. Params: title, portions, eatBy (DateKey, shown as a weekday). */
export type LeftoverReasonKey = 'leftover.useUp' | 'leftover.swapIn' | 'leftover.fromFreezer'

export interface LeftoverSuggestion {
  weekday: Weekday
  leftoverId: string
  kind: 'free' | 'swap'
  portions: number
  reason: { key: LeftoverReasonKey; params: Record<string, string | number> }
}

export interface UseItUpInput {
  plan: WeekPlan
  locale: string
  today: DateKey
  /** Open leftovers. */
  leftovers: readonly Leftover[]
  /** Leftover ids already planned in other weeks (those in `plan` are found there). */
  planned?: ReadonlySet<string>
}

export function useItUp(input: UseItUpInput): LeftoverSuggestion[] {
  const { plan, locale, today } = input
  const planned = new Set(input.planned)
  // a day that is over does not hold its leftover
  for (const d of plan.days) if (d.leftoverId && dateOf(plan.weekStart, d.weekday, locale) >= today) planned.add(d.leftoverId)
  const week = WEEKDAYS.map((weekday) => ({ weekday, date: dateOf(plan.weekStart, weekday, locale), day: plan.days.find((d) => d.weekday === weekday) }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const taken = new Set<Weekday>()
  const out: LeftoverSuggestion[] = []
  const free = (w: (typeof week)[number]) => w.date >= today && !taken.has(w.weekday) && isFreeDay(w.day)

  const fresh = sortEatNext(input.leftovers.filter((l) => l.place !== 'freezer' && !planned.has(l.id) && canPlanOn(l, today, today)))
  for (const l of fresh) {
    const limit = limitOf(l)!
    const params = { title: l.title, portions: l.portionsLeft, eatBy: limit }
    const slot = week.find((w) => free(w) && w.date <= limit)
    if (slot) {
      taken.add(slot.weekday)
      out.push({ weekday: slot.weekday, leftoverId: l.id, kind: 'free', portions: l.portionsLeft, reason: { key: 'leftover.useUp', params } })
      continue
    }
    const onLimit = week.find((w) => w.date === limit)
    if (onLimit && !taken.has(onLimit.weekday) && onLimit.day?.recipeId && onLimit.day.status === 'planned') {
      taken.add(onLimit.weekday)
      out.push({ weekday: onLimit.weekday, leftoverId: l.id, kind: 'swap', portions: l.portionsLeft, reason: { key: 'leftover.swapIn', params } })
    }
    // Otherwise nothing: the row offers "Freeze today" or "Eat today".
  }

  // ponytail: the spec says frozen leftovers are suggested "like any recipe, oldest first". Read here as at most one per week,
  // on the last free day left, so a freezer does not crowd out cooking.
  const oldest = sortEatNext(input.leftovers.filter((l) => l.place === 'freezer' && !planned.has(l.id)))[0]
  const last = [...week].reverse().find(free)
  if (oldest && last) {
    out.push({
      weekday: last.weekday,
      leftoverId: oldest.id,
      kind: 'free',
      portions: oldest.portionsLeft,
      reason: { key: 'leftover.fromFreezer', params: { title: oldest.title, portions: oldest.portionsLeft } },
    })
  }
  return out
}
