// Remembered ingredient-link corrections (spec §6, §7, §12). Matching order for a recipe line:
// override, then the deterministic matcher; the AI pass runs only for lines that stay unmatched and unoverridden.
import { db } from './db'
import { isCanned, matchIngredient, tokenize, type MatchContext, type MatchResult } from '../domain/match'
import type { LinkOverride } from './types'

/** Normalised ingredient text: the key of an override. */
export function linkKey(text: string): string {
  return tokenize(text ?? '').join(' ')
}

/** Tin or jar lines and fresh lines are corrected apart. Rows stored before this split have the plain `linkKey` and serve both. */
const variantKey = (text: string, context?: MatchContext): string => `${linkKey(text)}|${isCanned(text, context) ? 'canned' : 'fresh'}`

export type OverrideMap = Map<string, string | null>

export async function loadOverrides(): Promise<OverrideMap> {
  const rows: LinkOverride[] = await db.linkOverrides.toArray()
  return new Map(rows.map((r) => [r.key, r.itemId]))
}

export interface LinkResult extends MatchResult {
  /** True when a remembered correction decided the result (also "not a grocery item"). */
  overridden: boolean
}

/** Override first, then matchIngredient. */
export function linkLine(text: string, context: MatchContext | undefined, overrides: OverrideMap): LinkResult {
  const plain = linkKey(text)
  const key = plain && [variantKey(text, context), plain].find((k) => overrides.has(k))
  if (key) {
    const itemId = overrides.get(key)
    return itemId ? { itemId, confidence: 1, overridden: true } : { confidence: 0, overridden: true }
  }
  return { ...matchIngredient(text, context), overridden: false }
}

/** Store links found for single lines (Match again on the recipe screen). Not remembered as corrections. */
export async function setLineLinks(links: readonly { id: string; itemId: string; confidence: number }[]): Promise<void> {
  await db.transaction('rw', db.ingredientLines, async () => {
    for (const l of links) await db.ingredientLines.update(l.id, { itemId: l.itemId, matchConfidence: l.confidence })
  })
}

/** Store a correction and apply it to every IngredientLine in every recipe with the same normalised text and the same tin-or-fresh form. */
export async function setLinkOverride(text: string, itemId: string | null, context?: MatchContext): Promise<number> {
  const plain = linkKey(text)
  if (!plain) return 0
  const key = variantKey(text, context)
  return db.transaction('rw', db.linkOverrides, db.ingredientLines, async () => {
    await db.linkOverrides.put({ key, itemId, updatedAt: Date.now() })
    const same = (await db.ingredientLines.toArray()).filter((l) => linkKey(l.itemText ?? '') === plain && variantKey(l.itemText ?? '', l) === key)
    for (const l of same) {
      if (itemId) await db.ingredientLines.update(l.id, { itemId, matchConfidence: 1 })
      else await db.ingredientLines.update(l.id, { itemId: undefined, matchConfidence: undefined })
    }
    return same.length
  })
}
