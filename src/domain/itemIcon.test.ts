import { describe, expect, it } from 'vitest'
import { CATALOG } from './catalog'
import { iconKind } from './itemIcon'

describe('iconKind', () => {
  it('uses the catalog aisle, and fish for fish', () => {
    expect(iconKind('onion')).toBe('produce')
    expect(iconKind('chicken_thigh')).toBe('meat_fish')
    expect(iconKind('salmon')).toBe('fish')
    for (const c of CATALOG) expect(iconKind(c.id), c.id).toBeTruthy()
  })
  it('falls back to the given aisle for user items, then to other', () => {
    expect(iconKind('custom-1', 'drinks')).toBe('drinks')
    expect(iconKind('custom-1', 'nonsense')).toBe('other')
    expect(iconKind('custom-1')).toBe('other')
  })
  it('lists only fish ids that exist in the catalog', () => {
    const ids = new Set(CATALOG.map((c) => c.id))
    for (const id of ['salmon', 'smoked_salmon', 'cod', 'shrimp', 'sea_bass', 'trout', 'mackerel', 'mussels']) expect(ids.has(id), id).toBe(true)
  })
})
