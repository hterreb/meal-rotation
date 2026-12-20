import { describe, expect, it } from 'vitest'
import { buildEntries, buildReview, hasExactName, searchEntries } from './search'

describe('pantry search', () => {
  const entries = buildEntries('en', [{ id: 'own-1', name: 'Dragon fruit chips', aisle: 'other', synonyms: [] }])
  it('finds by English name, German name and own items', () => {
    expect(searchEntries(entries, 'milk').some((e) => e.id === 'milk')).toBe(true)
    expect(searchEntries(entries, 'Tomaten').some((e) => e.id === 'tomato')).toBe(true)
    expect(searchEntries(entries, 'dragon')[0].id).toBe('own-1')
    expect(searchEntries(entries, '   ')).toEqual([])
  })
  it('names results in the active language', () => {
    const de = buildEntries('de', [])
    expect(searchEntries(de, 'milk').find((e) => e.id === 'milk')?.name).toBe('Milch')
  })
  it('detects an exact name so no Add row is shown', () => {
    expect(hasExactName(entries, 'milk')).toBe(true)
    expect(hasExactName(entries, 'xyzzy')).toBe(false)
  })
})

describe('scan review', () => {
  const known = new Set(['a', 'b', 'c', 'd'])
  it('lists confident finds first, recipe items first, drops unknown ids, dedupes', () => {
    const r = buildReview(
      [
        { itemId: 'a', confidence: 0.8 },
        { itemId: 'b', confidence: 0.95 },
        { itemId: 'c', confidence: 0.3 },
        { itemId: 'zzz', confidence: 0.99 },
        { itemId: 'a', confidence: 0.9 },
      ],
      new Set(['a']),
      known,
    )
    expect(r.confident.map((f) => f.itemId)).toEqual(['a', 'b'])
    expect(r.confident[0].confidence).toBe(0.9)
    expect(r.uncertain.map((f) => f.itemId)).toEqual(['c'])
  })
})
