// Pantry rules (spec §6). Every item is in stock or out, with no quantities.
// - Staples count as in stock until marked out.
// - A scan only adds: it sets items in stock and never sets anything out.
// - Marking a shop done sets the bought items back to in stock.
import { CATALOG } from '../domain/catalog'
import { matchIngredient } from '../domain/match'
import { db } from './db'
import type { PantryItem, PantryScan, PantryScanFind, PantrySource, PantryState } from './types'

const STAPLE_IDS = new Set(CATALOG.filter((c) => c.staple).map((c) => c.id))

async function upsert(itemId: string, state: PantryState, source: PantrySource, isStaple?: boolean): Promise<void> {
  const existing = await db.pantryItems.get(itemId)
  await db.pantryItems.put({
    itemId,
    state,
    source,
    isStaple: isStaple ?? existing?.isStaple ?? STAPLE_IDS.has(itemId),
    updatedAt: Date.now(),
  })
}

/** Set one item to in stock or out. Creates the pantry row when none exists. */
export async function setItemState(itemId: string, state: PantryState, source: PantrySource = 'manual'): Promise<void> {
  await db.transaction('rw', db.pantryItems, () => upsert(itemId, state, source))
}

/**
 * Seed staples as in stock. Default: every catalog item with `staple: true`.
 * An item already in the pantry keeps its state (a staple the user marked out stays out).
 */
export async function seedStaples(itemIds?: string[]): Promise<void> {
  const ids = itemIds ?? CATALOG.filter((c) => c.staple).map((c) => c.id)
  await db.transaction('rw', db.pantryItems, async () => {
    for (const itemId of ids) {
      const existing = await db.pantryItems.get(itemId)
      if (existing) {
        if (!existing.isStaple) await db.pantryItems.put({ ...existing, isStaple: true })
        continue
      }
      await db.pantryItems.put({ itemId, state: 'in stock', isStaple: true, source: 'staple', updatedAt: Date.now() })
    }
  })
}

/**
 * Add an item to the pantry as in stock and return its id. Accepts a catalog or own item id,
 * or a free name: a name is matched to the catalog first, then to own items, and only then
 * becomes a new own item (aisle `other`).
 */
export async function addItem(itemIdOrNewName: string): Promise<string> {
  const input = itemIdOrNewName.trim()
  if (!input) throw new Error('addItem: empty name')
  let itemId: string | undefined
  if (CATALOG.some((c) => c.id === input) || (await db.items.get(input))) itemId = input
  if (!itemId) itemId = matchIngredient(input).itemId
  if (!itemId) {
    const lower = input.toLowerCase()
    itemId = (await db.items.toArray()).find((i) => i.name.toLowerCase() === lower)?.id
  }
  if (!itemId) {
    itemId = `own-${crypto.randomUUID()}`
    await db.items.put({ id: itemId, name: input, aisle: 'other', synonyms: [] })
  }
  await upsert(itemId, 'in stock', 'manual')
  return itemId
}

/** The shop is done: the bought items are in stock again. */
export async function markBought(itemIds: string[]): Promise<void> {
  await db.transaction('rw', db.pantryItems, async () => {
    for (const itemId of itemIds) await upsert(itemId, 'in stock', 'manual')
  })
}

export interface ScanMeta {
  photoCount: number
  /** What the model found; `confirmed` is set here from the confirmed ids. */
  finds: { itemId: string; confidence: number }[]
}

/**
 * Apply a confirmed scan review. Only adds: confirmed items become in stock, nothing is set out.
 * Records a PantryScan without photos. Returns the record.
 */
export async function applyScan(confirmedItemIds: string[], scanMeta: ScanMeta): Promise<PantryScan> {
  const confirmed = new Set(confirmedItemIds)
  const finds: PantryScanFind[] = scanMeta.finds.map((f) => ({
    itemId: f.itemId,
    confidence: f.confidence,
    confirmed: confirmed.has(f.itemId),
  }))
  const scan: PantryScan = { id: crypto.randomUUID(), scannedAt: Date.now(), photoCount: scanMeta.photoCount, finds }
  await db.transaction('rw', db.pantryItems, db.pantryScans, async () => {
    for (const itemId of confirmed) await upsert(itemId, 'in stock', 'scan')
    await db.pantryScans.put(scan)
  })
  return scan
}

export type { PantryItem }
