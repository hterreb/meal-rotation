import type { Language } from './core'
import type { Weekday } from '../db/types'

/** The Intl locale for dates: English uses day-month order ("21 Dec"), as the spec writes it. */
export const dateLocale = (lang: Language): string => (lang === 'en' ? 'en-GB' : lang)

// 2024-01-01 was a Monday, so day 1..7 maps to ISO weekdays.
const weekdayDate = (weekday: Weekday) => new Date(2024, 0, weekday)

export function weekdayName(lang: Language, weekday: Weekday, style: 'long' | 'short' | 'narrow' = 'long'): string {
  return new Intl.DateTimeFormat(dateLocale(lang), { weekday: style }).format(weekdayDate(weekday))
}

/** 'YYYY-MM-DD' (local calendar date) or Date -> e.g. "Sat, 20 Dec". */
export function formatDate(lang: Language, date: string | Date, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  const d = typeof date === 'string' ? new Date(`${date}T00:00:00`) : date
  return new Intl.DateTimeFormat(dateLocale(lang), options).format(d)
}
