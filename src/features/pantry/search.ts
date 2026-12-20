// Pure helpers: item search and scan review ordering. No React, no database.
import { AISLES, CATALOG } from '../../domain/catalog'
import { tokenize } from '../../domain/match'
import type { Language } from '../../i18n/core'
import type { Item } from '../../db/types'

export interface PantryEntry {
  id: string
  name: string
  aisle: string
  /** Normalised search phrases: both names and all synonyms. */
  phrases: string[]
}

const norm = (s: string) => tokenize(s).join(' ')

/** Catalog items plus the user's own items, named in the active language. */
export function buildEntries(lang: Language, ownItems: Item[]): PantryEntry[] {
  const known = new Set(CATALOG.map((c) => c.id))
  const fromCatalog = CATALOG.map((c) => ({
    id: c.id,
    name: c.name[lang],
    aisle: c.aisle as string,
    phrases: [c.name.en, c.name.de, ...c.synonyms].map(norm).filter(Boolean),
  }))
  const own = ownItems
    .filter((i) => !known.has(i.id))
    .map((i) => ({ id: i.id, name: i.name, aisle: i.aisle, phrases: [i.name, ...i.synonyms].map(norm).filter(Boolean) }))
  return [...fromCatalog, ...own]
}

/** Entries whose name or synonym contains every query token. Prefix matches first, then by name. */
export function searchEntries(entries: PantryEntry[], query: string, limit = 30): PantryEntry[] {
  const q = tokenize(query)
  if (q.length === 0) return []
  const scored: { e: PantryEntry; rank: number }[] = []
  for (const e of entries) {
    let best = Infinity
    for (const p of e.phrases) {
      if (!q.every((t) => p.includes(t))) continue
      const rank = p === q.join(' ') ? 0 : p.startsWith(q[0]) ? 1 : p.split(' ').some((w) => w.startsWith(q[0])) ? 2 : 3
      if (rank < best) best = rank
    }
    if (best < Infinity) scored.push({ e, rank: best })
  }
  return scored
    .sort((a, b) => a.rank - b.rank || a.e.name.localeCompare(b.e.name))
    .slice(0, limit)
    .map((s) => s.e)
}

/** True when the query already equals the name of an entry (then no "Add" row is offered). */
export function hasExactName(entries: PantryEntry[], query: string): boolean {
  const q = norm(query)
  return q !== '' && entries.some((e) => e.phrases.includes(q))
}

export function aisleLabel(lang: Language, aisle: string): string {
  return AISLES.find((a) => a.id === aisle)?.label[lang] ?? AISLES[AISLES.length - 1].label[lang]
}

export function aisleOrder(aisle: string): number {
  const i = AISLES.findIndex((a) => a.id === aisle)
  return i < 0 ? AISLES.length - 1 : i
}

/** Finds at or above this confidence are listed first in the review (none is pre-selected, spec §6). */
export const SCAN_CONFIDENT = 0.75

export interface ReviewFind {
  itemId: string
  confidence: number
  /** The user's recipes use this item. */
  used: boolean
}

/**
 * Split scan finds into confident (listed first) and uncertain.
 * Repeats keep the best confidence. Items the recipes use come first; then higher confidence.
 * Unknown ids (not in `knownIds`) are dropped.
 */
export function buildReview(
  finds: { itemId: string; confidence: number }[],
  usedIds: ReadonlySet<string>,
  knownIds: ReadonlySet<string>,
): { confident: ReviewFind[]; uncertain: ReviewFind[] } {
  const best = new Map<string, number>()
  for (const f of finds) {
    if (!knownIds.has(f.itemId)) continue
    best.set(f.itemId, Math.max(best.get(f.itemId) ?? 0, f.confidence))
  }
  const all: ReviewFind[] = [...best].map(([itemId, confidence]) => ({ itemId, confidence, used: usedIds.has(itemId) }))
  const order = (a: ReviewFind, b: ReviewFind) => Number(b.used) - Number(a.used) || b.confidence - a.confidence || a.itemId.localeCompare(b.itemId)
  return {
    confident: all.filter((f) => f.confidence >= SCAN_CONFIDENT).sort(order),
    uncertain: all.filter((f) => f.confidence < SCAN_CONFIDENT).sort(order),
  }
}
