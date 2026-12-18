import { describe, expect, it } from 'vitest'
import { AISLES, CATALOG } from './catalog'
import { INDEX_COLLISIONS, MATCH_THRESHOLD, matchIngredient } from './match'

const id = (text: string) => matchIngredient(text).itemId

describe('catalog integrity', () => {
  it('has unique ids, valid aisles and no phrase claimed by two items', () => {
    expect(new Set(CATALOG.map((c) => c.id)).size).toBe(CATALOG.length)
    const aisles = new Set(AISLES.map((a) => a.id))
    expect(CATALOG.every((c) => aisles.has(c.aisle))).toBe(true)
    expect(INDEX_COLLISIONS).toEqual([])
  })
  it('has about 200 items and about 30 staples', () => {
    expect(CATALOG.length).toBeGreaterThanOrEqual(180)
    expect(CATALOG.length).toBeLessThanOrEqual(260)
    const staples = CATALOG.filter((c) => c.staple).length
    expect(staples).toBeGreaterThanOrEqual(25)
    expect(staples).toBeLessThanOrEqual(35)
  })
})

describe('matchIngredient: synonyms, languages, plurals', () => {
  it('maps passata, strained tomatoes and passierte Tomaten to one item', () => {
    expect(id('passata')).toBe('passata')
    expect(id('strained tomatoes')).toBe('passata')
    expect(id('passierte Tomaten')).toBe('passata')
  })
  it('maps extra virgin olive oil and German names to olive oil', () => {
    expect(id('extra virgin olive oil')).toBe('olive_oil')
    expect(id('Olivenöl')).toBe('olive_oil')
    expect(id('natives Olivenöl extra')).toBe('olive_oil')
  })
  it('ignores case, plurals, umlauts and filler words', () => {
    expect(id('TOMATOES')).toBe('tomato')
    expect(id('Tomaten')).toBe('tomato')
    expect(id('frische Petersilie')).toBe('parsley')
    expect(id('fresh basil leaves')).toBe('basil')
    expect(id('Süßkartoffeln')).toBe('sweet_potato')
    expect(id('Suesskartoffel')).toBe('sweet_potato')
    expect(id('Kreuzkümmel')).toBe('cumin')
    expect(id('Zwiebeln')).toBe('onion')
    expect(id('red onions')).toBe('onion')
    expect(id('eggs')).toBe('egg')
    expect(id('Eier')).toBe('egg')
  })
  it('ignores notes after a comma or in parentheses', () => {
    expect(id('olive oil, extra virgin')).toBe('olive_oil')
    expect(id('butter (softened)')).toBe('butter')
  })
  it('reports a high confidence for a link and the threshold separates the tiers', () => {
    expect(matchIngredient('milk').confidence).toBeGreaterThanOrEqual(MATCH_THRESHOLD)
    expect(matchIngredient('fresh milk').confidence).toBeGreaterThanOrEqual(MATCH_THRESHOLD)
  })
})

describe('matchIngredient: false-positive traps (precision before coverage)', () => {
  it('coconut milk is not milk', () => {
    expect(id('coconut milk')).toBe('coconut_milk')
    expect(id('Kokosmilch')).toBe('coconut_milk')
  })
  it('milk lookalikes that are not in the catalog stay unmatched', () => {
    expect(id('rice milk')).toBeUndefined()
    expect(id('milk chocolate')).toBeUndefined()
    expect(id('almond milk')).toBe('almond_milk')
  })
  it('Tomatenmark is tomato paste, not tomatoes', () => {
    expect(id('Tomatenmark')).toBe('tomato_paste')
    expect(id('tomato paste')).toBe('tomato_paste')
    expect(id('Tomatensauce')).toBe('tomato_sauce')
  })
  it('Frühlingszwiebeln are not Zwiebeln', () => {
    expect(id('Frühlingszwiebeln')).toBe('spring_onion')
    expect(id('Zwiebeln')).toBe('onion')
    expect(id('spring onions')).toBe('spring_onion')
  })
  it('a known word inside a longer unknown phrase is never linked', () => {
    for (const text of ['apple pie filling', 'tomato soup', 'garlic bread', 'lemon curd', 'peanut oil', 'Kartoffelsalat']) {
      const r = matchIngredient(text)
      expect(r.itemId, text).toBeUndefined()
      expect(r.confidence, text).toBeLessThan(MATCH_THRESHOLD)
    }
  })
  it('empty or nonsense input does not match', () => {
    expect(matchIngredient('')).toEqual({ confidence: 0 })
    expect(matchIngredient('xyzzy')).toEqual({ confidence: 0 })
    expect(matchIngredient('2 3 4').itemId).toBeUndefined()
  })
})
