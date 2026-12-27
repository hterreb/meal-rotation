import { describe, expect, it } from 'vitest'
import { addAmounts, formatAmount, mergeAmounts, normalizeAmount, normalizeUnit, unitsCompatible } from './units'

describe('normalizeUnit', () => {
  it('maps EN and DE words to one canonical unit', () => {
    expect(normalizeUnit('TL')).toBe('tsp')
    expect(normalizeUnit('teaspoons')).toBe('tsp')
    expect(normalizeUnit('EL')).toBe('tbsp')
    expect(normalizeUnit('Tbsp.')).toBe('tbsp')
    expect(normalizeUnit('Dose')).toBe('tin')
    expect(normalizeUnit('can')).toBe('tin')
    expect(normalizeUnit('Zehe')).toBe('clove')
    expect(normalizeUnit('Stück')).toBe('piece')
    expect(normalizeUnit('Bund')).toBe('bunch')
    expect(normalizeUnit('Prise')).toBe('pinch')
    expect(normalizeUnit('Liter')).toBe('l')
  })
  it('returns undefined for words that are not units', () => {
    expect(normalizeUnit('large')).toBeUndefined()
    expect(normalizeUnit('onion')).toBeUndefined()
    expect(normalizeUnit(undefined)).toBeUndefined()
  })
  it('converts dl, cl and oz to the metric base', () => {
    expect(normalizeAmount(2, 'dl')).toEqual({ quantity: 200, unit: 'ml' })
    expect(normalizeAmount(4, 'oz')).toEqual({ quantity: 113, unit: 'g' })
    expect(normalizeAmount(1, 'bogus')).toBeUndefined()
    expect(normalizeAmount(8, 'fl. oz')).toEqual({ quantity: 240, unit: 'ml' })
    expect(normalizeUnit('Pck.')).toBe('pack')
    expect(normalizeUnit('unit')).toBe('piece')
  })
})

describe('mergeAmounts', () => {
  it('adds compatible units (spec §6)', () => {
    expect(mergeAmounts([{ quantity: 200, unit: 'g' }, { quantity: 300, unit: 'g' }])).toEqual([{ quantity: 500, unit: 'g' }])
    expect(mergeAmounts([{ quantity: 500, unit: 'ml' }, { quantity: 1, unit: 'l' }])).toEqual([{ quantity: 1.5, unit: 'l' }])
    expect(mergeAmounts([{ quantity: 700, unit: 'g' }, { quantity: 0.5, unit: 'kg' }])).toEqual([{ quantity: 1.2, unit: 'kg' }])
  })
  it('keeps incompatible units side by side (1 tin + 400 g)', () => {
    expect(mergeAmounts([{ quantity: 1, unit: 'tin' }, { quantity: 400, unit: 'g' }])).toEqual([
      { quantity: 1, unit: 'tin' },
      { quantity: 400, unit: 'g' },
    ])
    expect(mergeAmounts([{ quantity: 1, unit: 'tbsp' }, { quantity: 1, unit: 'tsp' }])).toHaveLength(2)
  })
  it('treats a bare count and piece as the same', () => {
    expect(mergeAmounts([{ quantity: 2 }, { quantity: 1, unit: 'piece' }])).toEqual([{ quantity: 3, unit: 'piece' }])
  })
  it('does not lose float precision', () => {
    expect(mergeAmounts([{ quantity: 0.1, unit: 'l' }, { quantity: 0.2, unit: 'l' }])).toEqual([{ quantity: 300, unit: 'ml' }])
  })
  it('keeps an item with no quantity and ignores it next to quantities', () => {
    expect(mergeAmounts([{}, {}])).toEqual([{}])
    expect(mergeAmounts([{}, { quantity: 2, unit: 'tbsp' }])).toEqual([{ quantity: 2, unit: 'tbsp' }])
    expect(mergeAmounts([])).toEqual([])
  })
  it('addAmounts refuses incompatible units', () => {
    expect(addAmounts({ quantity: 1, unit: 'tin' }, { quantity: 400, unit: 'g' })).toBeUndefined()
    expect(unitsCompatible('g', 'kg')).toBe(true)
    expect(unitsCompatible('g', 'ml')).toBe(false)
  })
})

describe('formatAmount', () => {
  it('formats per language with plural units and decimal comma', () => {
    expect(formatAmount({ quantity: 1.5, unit: 'l' }, 'en')).toBe('1.5 l')
    expect(formatAmount({ quantity: 1.5, unit: 'l' }, 'de')).toBe('1,5 l')
    expect(formatAmount({ quantity: 2, unit: 'tbsp' }, 'de')).toBe('2 EL')
    expect(formatAmount({ quantity: 1, unit: 'tin' }, 'en')).toBe('1 tin')
    expect(formatAmount({ quantity: 2, unit: 'tin' }, 'de')).toBe('2 Dosen')
    expect(formatAmount({ quantity: 3, unit: 'piece' }, 'en')).toBe('3')
    expect(formatAmount({}, 'en')).toBe('')
  })
})
