import { describe, expect, it } from 'vitest'
import { linkAddsInfo } from './linkLabel'

describe('linkAddsInfo', () => {
  it('is false when the text already names the item', () => {
    expect(linkAddsInfo('lemon', ['Lemon', 'Zitrone'])).toBe(false)
    expect(linkAddsInfo('lemons, juiced', ['Lemon', 'Zitrone'])).toBe(false)
    expect(linkAddsInfo('extra virgin olive oil', ['Olive oil', 'Olivenöl'])).toBe(false)
    expect(linkAddsInfo('Zitronen', ['Lemon', 'Zitrone'])).toBe(false)
  })

  it('is true when the item is something else than the text says', () => {
    expect(linkAddsInfo('coconut milk', ['Milk', 'Milch'])).toBe(true)
    expect(linkAddsInfo('tomatoes', ['Canned tomatoes', 'Dosentomaten'])).toBe(true)
    expect(linkAddsInfo('spaghetti', ['Pasta', 'Nudeln'])).toBe(true)
  })
})
