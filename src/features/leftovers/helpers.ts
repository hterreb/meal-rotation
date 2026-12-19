// Pure helpers of the leftovers UI: state text (§7), limit source (§6), split places (§4, §5), days to plan on (§8). No React, no Dexie.
import type { DateKey, Leftover, Place, Recipe } from '../../db/types'
import { addDays } from '../../domain/rotation'
import { canStore, daysBetween, leftoverState, type LeftoverStateName } from '../../domain/leftovers'

/** The slice of the i18n helpers the text builders need (translate / translatePlural bound to a language). */
export interface Tr {
  t: (key: string, params?: Record<string, string | number>) => string
  plural: (base: string, count: number, params?: Record<string, string | number>) => string
  /** 'YYYY-MM-DD' to a short date such as "3 Dec". */
  date: (key: DateKey) => string
}

export interface StateText {
  state: LeftoverStateName
  /** Only the past state is shown in the Alert colour (§10). */
  alert: boolean
  /** One or two short lines, in reading order. */
  lines: string[]
}

/** The §7 table: state of a leftover as text. Nothing in the text claims the food is safe. */
export function stateText(l: Leftover, today: DateKey, tr: Tr): StateText {
  const s = leftoverState(l, today)
  switch (s.state) {
    case 'frozen': {
      const lines = [tr.t('leftovers.state.frozen', { date: tr.date(l.frozenOn ?? l.storedOn) })]
      if (s.qualityDropped) lines.push(tr.t('leftovers.state.frozenOld'))
      return { state: s.state, alert: false, lines }
    }
    case 'past': return { state: s.state, alert: true, lines: [tr.t('leftovers.state.past')] }
    case 'last': return { state: s.state, alert: false, lines: [tr.t('leftovers.state.last')] }
    case 'soon': return { state: s.state, alert: false, lines: [tr.t('leftovers.state.soon')] }
    default:
      return { state: s.state, alert: false, lines: s.daysLeft !== undefined && Number.isFinite(s.daysLeft) ? [tr.plural('leftovers.state.fresh', s.daysLeft)] : [] }
  }
}

export type LimitInfo =
  | { kind: 'fridge'; days: number }
  | { kind: 'rice'; days: number }
  | { kind: 'thawed'; days: number }
  | { kind: 'kitchen'; days: number; fromRecipe: boolean }
  | { kind: 'freezer'; months: number }

/** Which rule gave the guidance date. Read back from the leftover, so a later change of the fridge setting does not rewrite old rows. */
export function limitInfo(l: Pick<Leftover, 'place' | 'cookedOn' | 'guidanceEatBy' | 'thawedOn' | 'eatByOrigin' | 'rice' | 'freezerBestMonths'>): LimitInfo {
  if (l.place === 'freezer' || !l.guidanceEatBy) return { kind: 'freezer', months: l.freezerBestMonths ?? 3 }
  if (l.place === 'kitchen') return { kind: 'kitchen', days: daysBetween(l.cookedOn, l.guidanceEatBy), fromRecipe: l.eatByOrigin === 'recipe' }
  if (l.thawedOn) return { kind: 'thawed', days: daysBetween(l.thawedOn, l.guidanceEatBy) }
  const days = daysBetween(l.cookedOn, l.guidanceEatBy)
  // Rows stored before 20 December 2026 carry no rice flag; no fridge profile gives 1 day, so 1 day means rice there.
  return l.rice || days <= 1 ? { kind: 'rice', days } : { kind: 'fridge', days }
}

/** Text of the limit and its source, shown when the eat-by date is tapped. */
export function limitText(info: LimitInfo, tr: Pick<Tr, 't'>): string {
  switch (info.kind) {
    case 'fridge': {
      const n = Math.min(4, Math.max(2, info.days))
      return tr.t('leftovers.limit.fridge', { count: info.days, source: tr.t(`leftovers.source.fridge${n as 2 | 3 | 4}`) })
    }
    // Each profile's value has its own source (§6): rice 1 (UK, DE/CH) or 3 (US); thawed 1 (UK), 2 (DE/CH) or 3 (US).
    case 'rice': return tr.t(`leftovers.limit.rice${info.days >= 3 ? 3 : 1}`)
    case 'thawed': return tr.t(`leftovers.limit.thawed${Math.min(3, Math.max(1, info.days)) as 1 | 2 | 3}`)
    case 'kitchen': return tr.t(info.fromRecipe ? 'leftovers.limit.kitchen' : 'leftovers.limit.kitchenDefault', { count: info.days })
    case 'freezer': return tr.t('leftovers.limit.freezer', { count: info.months })
  }
}

// ---------- split storage (§4) ----------

export const PLACES: readonly Place[] = ['fridge', 'freezer', 'kitchen']

/** Why a chip is off, or a note for a chip that is on. */
export function placeNote(place: Place, recipe: Pick<Recipe, 'keepsAtRoomTemp' | 'freezable'> | undefined): 'kitchenNo' | 'freezerNo' | 'freezerUnknown' | undefined {
  if (place === 'kitchen' && !canStore('kitchen', recipe)) return 'kitchenNo'
  if (place === 'freezer') return recipe?.freezable === 'no' ? 'freezerNo' : recipe?.freezable === 'yes' ? undefined : 'freezerUnknown'
  return undefined
}

/** The place a new split row starts with: the first one not used yet that the dish may go to. Undefined when none is left. */
export function nextSplitPlace(used: readonly Place[], recipe: Pick<Recipe, 'keepsAtRoomTemp' | 'freezable'> | undefined): Place | undefined {
  return PLACES.find((p) => !used.includes(p) && canStore(p, recipe))
}

/** Splits that will be logged: portions above 0, each place once (the first row wins). */
export function loggableSplits(rows: readonly { place: Place; portions: number }[]): { place: Place; portions: number }[] {
  const seen = new Set<Place>()
  const out: { place: Place; portions: number }[] = []
  for (const r of rows) {
    if (r.portions <= 0 || seen.has(r.place)) continue
    seen.add(r.place)
    out.push(r)
  }
  return out
}

// ---------- planning (§8) ----------

/** Dates from today to the last day of today's week. */
export function daysLeftInWeek(today: DateKey, weekStart: DateKey): DateKey[] {
  const left = 6 - daysBetween(weekStart, today)
  return Array.from({ length: Math.max(0, left) + 1 }, (_, i) => addDays(today, i))
}
