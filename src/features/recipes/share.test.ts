import { describe, expect, it } from 'vitest'
import { firstUrl, knownRecipeId, sharedUrl } from './share'

describe('firstUrl', () => {
  it('drops punctuation and brackets around the link', () => {
    expect(firstUrl('(see https://x.com/recipe).')).toBe('https://x.com/recipe')
    expect(firstUrl('Look: https://x.com/recipe, yum!')).toBe('https://x.com/recipe')
    expect(firstUrl('„https://x.com/a?b=1“…')).toBe('https://x.com/a?b=1')
    expect(sharedUrl(`?text=${encodeURIComponent('[https://x.com/recipe].')}`)).toBe('https://x.com/recipe')
  })
  it('keeps brackets that belong to the link', () => {
    const wiki = 'https://en.wikipedia.org/wiki/Pasta_(disambiguation)'
    expect(firstUrl(wiki)).toBe(wiki)
    expect(firstUrl(`(${wiki}).`)).toBe(wiki)
    expect(firstUrl('https://x.com/a/')).toBe('https://x.com/a/')
  })
})

describe('knownRecipeId', () => {
  const recipes = [{ id: 'a', sourceUrl: 'https://x.test/a' }, { id: 'b' }]
  it('finds the recipe with exactly this link', () => expect(knownRecipeId(recipes, 'https://x.test/a')).toBe('a'))
  it('is undefined for a new link or a library that is not loaded', () => {
    expect(knownRecipeId(recipes, 'https://x.test/a/')).toBeUndefined()
    expect(knownRecipeId(undefined, 'https://x.test/a')).toBeUndefined()
  })
})
