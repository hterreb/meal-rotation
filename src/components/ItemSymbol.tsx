// One component for every place that shows an item icon (pantry symbols spec §2).
// Mapped and drawn: the item's symbol, tinted with the text colour. Mapped but not drawn yet: the aisle icon.
// Not mapped (no row of its own, or a custom item): its first letter, large, no circle. Always aria-hidden.
import type { CSSProperties } from 'react'
import { symbolFor } from '../domain/symbols'
import { iconKind } from '../domain/itemIcon'
import { AisleIcon } from './icons'
import './item-symbol.css'

// File URLs of the drawn symbols only, known at build time. Vite emits each as its own hashed file (see assetsInlineLimit).
const DRAWN: ReadonlyMap<string, string> = new Map(
  Object.entries(import.meta.glob<string>('../assets/symbols/*.svg', { eager: true, query: '?url', import: 'default' })).map(
    ([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.svg'.length), url],
  ),
)

interface Props {
  itemId: string
  /** Item name, for the letter fallback. */
  name: string
  aisle?: string
  /** 32 in pantry, scan and pantry-check rows; 24 where space is tight. */
  size?: 24 | 32
}

export function ItemSymbol({ itemId, name, aisle, size = 32 }: Props) {
  const symbolId = symbolFor(itemId)
  const url = symbolId ? DRAWN.get(symbolId) : undefined
  const box = { '--sym': `${size}px` } as CSSProperties
  if (url) return <span className="item-symbol item-symbol--drawn" style={{ ...box, '--sym-url': `url("${url}")` } as CSSProperties} aria-hidden="true" />
  // ponytail: transitional. Mapped but not drawn yet, so the aisle icon stands in. Remove this branch (and
  // AisleIcon, iconKind) when every catalogue symbol is drawn.
  if (symbolId) return <span className="item-symbol item-symbol--aisle" style={box} aria-hidden="true"><AisleIcon kind={iconKind(itemId, aisle)} /></span>
  return <span className="item-symbol item-symbol--letter" style={box} aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
}
