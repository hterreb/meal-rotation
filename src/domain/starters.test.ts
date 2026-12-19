import { describe, expect, it } from 'vitest'
import { DEFAULT_TIME_BUDGETS } from '../db/types'
import { parseIngredientLine } from './ingredients'
import { matchIngredient } from './match'
import { STARTERS } from './starters'

describe('starter recipes', () => {
  it('give one dinner for each weekday, at the default time budget', () => {
    expect(STARTERS.map((s) => s.weekday)).toEqual([1, 2, 3, 4, 5, 6, 7])
    for (const s of STARTERS) expect(s.effort, s.key).toBe(DEFAULT_TIME_BUDGETS[s.weekday])
  })

  it('link every ingredient line to a catalog item, in both languages, so the shopping list works', () => {
    const misses: string[] = []
    for (const s of STARTERS) {
      for (const lang of ['en', 'de'] as const) {
        expect(s[lang].ingredients.length, `${s.key} ${lang}`).toBe(s.en.ingredients.length)
        for (const raw of s[lang].ingredients) {
          const p = parseIngredientLine(raw)
          if (!matchIngredient(p.item, { unit: p.unit, note: p.note }).itemId) misses.push(`${lang}: ${raw}`)
        }
      }
    }
    expect(misses).toEqual([])
  })

  it('match the same items in English and German', () => {
    const ids = (lines: string[]) => lines.map((raw) => { const p = parseIngredientLine(raw); return matchIngredient(p.item, { unit: p.unit, note: p.note }).itemId })
    for (const s of STARTERS) expect(ids(s.de.ingredients), s.key).toEqual(ids(s.en.ingredients))
  })
})
