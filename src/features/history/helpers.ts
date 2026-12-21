import type { PlannedDay, Weekday } from '../../db/types'
import type { DayOutcomeChoice } from '../../db/week'
import type { WeekSummary } from '../../domain/weeks'
import { firstWeekday } from '../../domain/rotation'
import { translate, type Language } from '../../i18n/core'
import { dateLocale } from '../../i18n/format'

const ORDER = ['cooked', 'leftovers', 'other', 'notCooked', 'skipped', 'planned'] as const

/** "5 cooked, 1 skipped, 1 leftovers": counts above zero, Unconfirmed and Planned merged as "planned". Empty when nothing is planned. */
export function summaryLine(sum: WeekSummary, lang: Language): string {
  const merged = { ...sum, planned: sum.planned + sum.unconfirmed }
  return ORDER.filter((k) => merged[k] > 0).map((k) => translate(lang, `history.sum.${k}`, { count: merged[k] })).join(', ')
}

/** "4–10 Jan" for the week that starts on `weekStart`. */
export function weekRange(lang: Language, weekStart: string, endKey: string): string {
  const f = new Intl.DateTimeFormat(dateLocale(lang), { day: 'numeric', month: 'short' })
  return f.formatRange(new Date(`${weekStart}T00:00:00`), new Date(`${endKey}T00:00:00`))
}

/** The seven weekdays in the locale's order. */
export const weekdaysOf = (locale: string): Weekday[] => Array.from({ length: 7 }, (_, i) => (((firstWeekday(locale) - 1 + i) % 7) + 1) as Weekday)

/** The choice that puts a day back as it is now (the Undo of an outcome change). Undefined for a day that has no outcome to restore. */
export function choiceOf(d: PlannedDay): DayOutcomeChoice | undefined {
  if (d.status === 'cooked') return 'cooked'
  if (d.status === 'notCooked') return 'notCooked'
  if (d.status === 'planned') return 'planned'
  if (d.status === 'other' && d.cookedInstead) return { other: d.cookedInstead }
  return undefined
}
