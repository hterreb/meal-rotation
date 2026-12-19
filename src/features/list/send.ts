// Shared by the List tab and the pantry-check sheet: send the open lines of a week's list to Bring!.
import { sendToBring } from '../../api/client'
import { db } from '../../db/db'
import { markExported, openBringLines } from '../../db/list'
import { addDays } from '../../domain/rotation'
import type { Lang } from '../../domain/units'
import { formatDate, type TextKey } from '../../i18n'

/** The list's name: "Week of 21 December", or for n weeks "21 Dec – 3 Jan" (first day to last day). */
export function listTitle(week: string, weeks: number, t: (key: TextKey, vars?: Record<string, string | number>) => string, lang: Lang): string {
  if (weeks <= 1) return t('list.week', { date: formatDate(lang, week, { day: 'numeric', month: 'long' }) })
  const short = (d: string) => formatDate(lang, d, { day: 'numeric', month: 'short' })
  return t('list.weeks', { from: short(week), to: short(addDays(week, 7 * weeks - 1)) })
}

/** Bring! reads the list through a recipe page; the amounts are already merged, so no rescaling. */
const BRING_SERVINGS = 1

/** Posts the open lines, records the export and returns the Bring! deeplink. Throws what sendToBring throws. */
export async function sendWeekToBring(week: string, title: string, lang: Lang): Promise<string> {
  const [list, extraItems] = await Promise.all([db.shoppingLists.get(week), db.items.toArray()])
  const lines = openBringLines(list?.lines ?? [], extraItems, lang)
  const { deeplink } = await sendToBring({ title, lines, servings: BRING_SERVINGS }, lang)
  await markExported(week)
  return deeplink
}
