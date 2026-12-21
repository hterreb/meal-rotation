import { describe, expect, it } from 'vitest'
import { knownRecipeId } from './share'

describe('knownRecipeId', () => {
  const recipes = [{ id: 'a', sourceUrl: 'https://x.test/a' }, { id: 'b' }]
  it('finds the recipe with exactly this link', () => expect(knownRecipeId(recipes, 'https://x.test/a')).toBe('a'))
  it('is undefined for a new link or a library that is not loaded', () => {
    expect(knownRecipeId(recipes, 'https://x.test/a/')).toBeUndefined()
    expect(knownRecipeId(undefined, 'https://x.test/a')).toBeUndefined()
  })
})
