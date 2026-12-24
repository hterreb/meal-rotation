import { describe, expect, it } from 'vitest'
import { mainItemOf } from './recipeSymbol'
import { STARTERS } from './starters'

describe('mainItemOf', () => {
  it('reads the main ingredient tag, in English and German; no match, no guess', () => {
    expect(mainItemOf({ tags: { mainIngredient: 'salmon' } })).toBe('salmon')
    expect(mainItemOf({ tags: { mainIngredient: 'Lachs' } })).toBe('salmon')
    expect(mainItemOf({ tags: { mainIngredient: 'zorbo' } })).toBeUndefined()
    expect(mainItemOf({ tags: {} })).toBeUndefined()
  })
  it('every starter dinner has a symbol in both languages', () => {
    for (const s of STARTERS) for (const lang of ['en', 'de'] as const) expect(mainItemOf({ tags: s[lang] }), `${s.key} ${lang}`).toBeTruthy()
  })
})
