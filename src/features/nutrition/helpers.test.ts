import { describe, expect, it } from 'vitest'
import type { IngredientLine, NutritionFacts } from '../../db/types'
import { notesOf, parseNumber, rowsOf } from './helpers'

const facts = (over: Partial<NutritionFacts> = {}): NutritionFacts => ({
  recipeId: 'r', energyKcal: 483, fat: 17.4, saturates: 5.5, sugars: 8.2, salt: 1.26, servingWeight: 400,
  vegetableGrams: 0, meatGrams: 0, fishGrams: 0, pulseGrams: 0, wholegrainGrams: 0, origin: 'calculated', coverage: 1, assumptions: [], ...over,
})
const line = (id: string, rawText: string): IngredientLine => ({ id, recipeId: 'r', rawText })
const rating = { levels: { energy: 'low', fat: 'medium', saturates: 'high', sugars: 'low', salt: 'medium' }, plus: { fibre: false, vegetables: false }, score: 5, label: 'medium' } as const

describe('rowsOf', () => {
  it('rounds energy to 10, grams to whole numbers, salt to 0.1, and gives the share of the reference intake', () => {
    const rows = rowsOf(facts(), rating)
    expect(rows.map((r) => [r.measure, r.amount, r.share, r.level])).toEqual([
      ['energy', 480, 24, 'low'], ['fat', 17, 25, 'medium'], ['saturates', 6, 28, 'high'], ['sugars', 8, 9, 'low'], ['salt', 1.3, 21, 'medium'],
    ])
  })
})

describe('notesOf', () => {
  it('lists assumed amounts and unmatched lines, and one sentence for salt to taste', () => {
    const f = facts({ assumptions: [
      { lineId: 'a', kind: 'assumed', grams: 15 }, { lineId: 'b', kind: 'assumed', grams: 2 }, { lineId: 'p', kind: 'notCounted' },
      { lineId: 'c', kind: 'unmatched' }, { lineId: 'gone', kind: 'noWeight' },
    ] })
    const out = notesOf(f.assumptions, [line('a', 'oil for frying'), line('b', 'salt to taste'), line('p', 'pepper to taste'), line('c', 'some herbs')], true)
    expect(out).toEqual([
      { kind: 'saltAssumed' },
      { kind: 'assumed', line: 'oil for frying', grams: 15 },
      { kind: 'unmatched', line: 'some herbs', grams: undefined },
    ])
  })
})

describe('parseNumber', () => {
  it('accepts a decimal comma and rejects empty, negative and text', () => {
    expect(parseNumber('1,5')).toBe(1.5)
    expect(parseNumber(' 480 ')).toBe(480)
    expect(parseNumber('')).toBeUndefined()
    expect(parseNumber('-3')).toBeUndefined()
    expect(parseNumber('abc')).toBeUndefined()
  })
})
