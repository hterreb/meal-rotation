import { describe, expect, it } from 'vitest'
import { AISLES, CATALOG } from './catalog'
import { AISLE_ICONS, itemIcon, NEUTRAL_ICON } from './itemIcon'

// Emoji from Unicode 15 and later. Older devices (iOS < 16.4, Android < 13) show a missing-glyph box.
const TOO_NEW = ['🫚', '🫛', '🪿', '🫎', '🫏', '🪼', '🪽', '🪻', '🫨', '🩷', '🩵', '🩶', '🫷', '🫸', '🪭', '🪮', '🪇', '🪈', '🛜', '🐦‍⬛', '🍄‍🟫', '🫜', '🫟', '🪾', '🫩']

describe('itemIcon', () => {
  it('gives every catalog item a non-empty icon', () => {
    for (const c of CATALOG) expect(itemIcon(c.id), c.id).toBeTruthy()
  })
  it('uses specific emoji for common items', () => {
    expect(itemIcon('onion')).toBe('🧅')
    expect(itemIcon('milk')).toBe('🥛')
    expect(itemIcon('olive_oil')).toBe('🫒')
  })
  it('falls back to the aisle for unmapped items and for user items', () => {
    expect(itemIcon('custom-1', 'drinks')).toBe(AISLE_ICONS.drinks)
    expect(itemIcon('custom-1', 'nonsense')).toBe(NEUTRAL_ICON)
    expect(itemIcon('custom-1')).toBe(NEUTRAL_ICON)
    expect(AISLES.every((a) => AISLE_ICONS[a.id])).toBe(true)
  })
  it('uses no emoji newer than Unicode 14', () => {
    const all = [...Object.values(AISLE_ICONS), NEUTRAL_ICON, ...CATALOG.map((c) => itemIcon(c.id))]
    for (const e of all) for (const bad of TOO_NEW) expect(e.includes(bad), `${e} vs ${bad}`).toBe(false)
  })
})
