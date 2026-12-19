// One component for every place that shows an item icon (pantry symbols spec §2).
// Mapped: the item's symbol, tinted with the text colour. Not mapped (a custom item): its first letter, large,
// no circle. Always aria-hidden.
import type { CSSProperties } from 'react'
import { symbolFor } from '../domain/symbols'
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
  /** 32 in pantry, scan and pantry-check rows; 24 where space is tight. */
  size?: 24 | 32
}

export function ItemSymbol({ itemId, name, size = 32 }: Props) {
  const symbolId = symbolFor(itemId)
  const url = symbolId ? DRAWN.get(symbolId) : undefined
  const box = { '--sym': `${size}px` } as CSSProperties
  if (url) return <span className="item-symbol item-symbol--drawn" style={{ ...box, '--sym-url': `url("${url}")` } as CSSProperties} aria-hidden="true" />
  return <span className="item-symbol item-symbol--letter" style={box} aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
}
