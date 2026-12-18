// Shared by the List tab and the pantry-check sheet: send the open lines of a week's list to Bring!.
import { sendToBring } from '../../api/client'
import { db } from '../../db/db'
import { markExported, openBringLines } from '../../db/list'
import type { Lang } from '../../domain/units'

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
