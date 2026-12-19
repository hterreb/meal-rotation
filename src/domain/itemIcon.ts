// Icon for a pantry or list item: one line icon per aisle (design doc: one-colour icons in Ink).
// Fish gets its own icon, so salmon does not show a cut of meat. Items outside the catalog use the
// aisle they were given, else 'other'.
import { AISLES, CATALOG, type AisleId } from './catalog'

export type IconKind = AisleId | 'fish'

const FISH = new Set(['salmon', 'smoked_salmon', 'cod', 'shrimp', 'sea_bass', 'trout', 'mackerel', 'mussels'])
const aisleById = new Map(CATALOG.map((c) => [c.id, c.aisle]))
const aisleIds = new Set<string>(AISLES.map((a) => a.id))

export function iconKind(itemId: string, aisle?: string): IconKind {
  if (FISH.has(itemId)) return 'fish'
  return aisleById.get(itemId) ?? (aisle && aisleIds.has(aisle) ? (aisle as AisleId) : 'other')
}
