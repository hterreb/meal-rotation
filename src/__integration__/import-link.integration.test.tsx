// Link import (network mocked with a contract ImportedRecipe) -> review -> save -> lines linked by the matcher -> a link correction applies to other recipes.
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db } from '../db/db'
import type { ImportedRecipe } from '../api/contract'
import { goTab, mockApi, renderApp, seed } from './helpers'

const PAD_THAI: ImportedRecipe = {
  title: 'Mocked Pad Thai',
  servings: 2,
  ingredients: ['200 g rice noodles', '2 eggs', '1 lime', '3 tbsp fish sauce'],
  steps: ['Soak the noodles.', 'Stir fry everything.'],
  totalTime: 25,
  tags: { dishType: 'Noodles', cuisine: 'Thai', effort: 'quick' },
  sourceUrl: 'https://example.test/pad-thai',
}

async function importFromLink(user: ReturnType<typeof renderApp>['user'], url: string) {
  await goTab(user, 'Recipes')
  await user.click(await screen.findByRole('button', { name: 'Add recipe' }))
  await user.click(await screen.findByRole('button', { name: 'From a link' }))
  const sheet = await screen.findByRole('dialog', { name: 'Import from a link' })
  await user.type(within(sheet).getByLabelText('Recipe link'), url)
  await user.click(within(sheet).getByRole('button', { name: 'Import recipe' }))
}

describe('import from a link', () => {
  it('sends the URL with a Turnstile token, fills the review screen, saves, and links the ingredient lines', async () => {
    const api = mockApi({ '/api/import/url': { json: { recipe: PAD_THAI } }, '/api/link': { json: { links: [] } }, '/api/tags': { json: { tags: {} } } })
    await seed({ recipes: [], suggestionsOn: false })
    const { user } = renderApp()
    await importFromLink(user, 'https://example.test/pad-thai')

    const review = await screen.findByRole('dialog', { name: 'Check the recipe' })
    expect((within(review).getByLabelText('Title') as HTMLInputElement).value).toBe('Mocked Pad Thai')
    expect((within(review).getByLabelText('Servings') as HTMLInputElement).value).toBe('2')
    expect((within(review).getByLabelText('Total time (min)') as HTMLInputElement).value).toBe('25')
    const ingredients = within(review).getAllByLabelText('Ingredient', { exact: true }) as HTMLInputElement[]
    expect(ingredients.map((i) => i.value)).toEqual(['rice noodles', 'eggs', 'lime', 'fish sauce'])

    // Editable before saving
    await user.clear(within(review).getByLabelText('Title'))
    await user.type(within(review).getByLabelText('Title'), 'Pad Thai (mine)')
    await user.click(within(review).getByRole('button', { name: 'Save recipe' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Recipe saved' })).getByRole('button', { name: 'Done' }))
    expect(await screen.findByRole('button', { name: /Pad Thai \(mine\)/ })).toBeTruthy()

    const [call] = api.to('/api/import/url')
    expect(call.body).toEqual({ url: 'https://example.test/pad-thai', lang: 'en' })
    expect(call.headers['cf-turnstile-response']).toBe('integration-token')

    const [recipe] = await db.recipes.toArray()
    expect(recipe).toMatchObject({ title: 'Pad Thai (mine)', sourceType: 'url', sourceUrl: 'https://example.test/pad-thai', servings: 2, totalTime: 25 })
    const lines = (await db.ingredientLines.where('recipeId').equals(recipe.id).toArray()).sort((a, b) => a.id.localeCompare(b.id))
    expect(lines.map((l) => [l.itemId, l.quantity, l.unit])).toEqual([
      ['rice_noodles', 200, 'g'],
      ['egg', 2, undefined],
      ['lime', 1, undefined],
      ['fish_sauce', 3, 'tbsp'],
    ])
    expect(lines[3].rawText).toBe('3 tbsp fish sauce') // the raw line is always kept
  })

  it('a failing import shows an error and offers typing it in', async () => {
    mockApi({ '/api/import/url': { status: 422, json: { error: 'no_recipe' } } })
    await seed({ recipes: [], suggestionsOn: false })
    const { user } = renderApp()
    await importFromLink(user, 'https://example.test/nothing')
    const sheet = await screen.findByRole('dialog', { name: 'Import from a link' })
    expect((await within(sheet).findByRole('alert')).textContent).toMatch(/no recipe/i)
    await user.click(within(sheet).getByRole('button', { name: 'Type it in instead' }))
    expect(await screen.findByRole('dialog', { name: 'Check the recipe' })).toBeTruthy()
    expect(await db.recipes.count()).toBe(0)
  })

  it('a quota error from the Worker is explained and nothing is saved', async () => {
    mockApi({ '/api/import/url': { status: 503, json: { error: 'ai_quota_exhausted' } } })
    await seed({ recipes: [], suggestionsOn: false })
    const { user } = renderApp()
    await importFromLink(user, 'https://example.test/x')
    const sheet = await screen.findByRole('dialog', { name: 'Import from a link' })
    expect((await within(sheet).findByRole('alert')).textContent).toMatch(/limit/i)
    expect(await db.recipes.count()).toBe(0)
  })

  it('an ingredient link correction is remembered and applies to another recipe with the same ingredient text', async () => {
    mockApi({ '/api/import/url': { json: { recipe: PAD_THAI } }, '/api/link': { json: { links: [] } }, '/api/tags': { json: { tags: {} } } })
    await seed({ recipes: [{ title: 'Larb', servings: 2, lines: [['2 tbsp fish sauce', 'fish_sauce', 2, 'tbsp'], ['1 lime', 'lime', 1]] }], suggestionsOn: false })
    const { user } = renderApp()
    await importFromLink(user, 'https://example.test/pad-thai')
    const review = await screen.findByRole('dialog', { name: 'Check the recipe' })
    await user.click(within(review).getByRole('button', { name: 'Save recipe' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Recipe saved' })).getByRole('button', { name: 'Done' }))

    // Correct "fish sauce" in the imported recipe: it is not a grocery item for this user.
    await user.click(await screen.findByRole('button', { name: /Mocked Pad Thai/ }))
    const detail = await screen.findByRole('dialog', { name: 'Mocked Pad Thai' })
    await user.click(within(detail).getByRole('button', { name: 'Edit links' }))
    await user.click(within(detail).getByRole('button', { name: /Change item for .*fish sauce/ }))
    const picker = await screen.findByRole('dialog', { name: 'Which item is this?' })
    await user.click(within(picker).getByRole('button', { name: /^Not a grocery item/ }))

    await waitFor(async () => {
      const lines = await db.ingredientLines.toArray()
      const sauce = lines.filter((l) => /fish sauce/.test(l.rawText))
      expect(sauce).toHaveLength(2) // Pad Thai and Larb
      expect(sauce.every((l) => l.itemId === undefined)).toBe(true)
    })
    // Other lines are untouched.
    expect((await db.ingredientLines.toArray()).filter((l) => l.itemId === 'lime')).toHaveLength(2)
    expect(await db.linkOverrides.toArray()).toMatchObject([{ key: 'fish sauce|fresh', itemId: null }])

    // The remembered correction decides the next import as well.
    await user.click(within(detail).getByRole('button', { name: 'Close' }))
    await importFromLink(user, 'https://example.test/pad-thai')
    await user.click(within(await screen.findByRole('dialog', { name: 'Check the recipe' })).getByRole('button', { name: 'Save recipe' }))
    await screen.findByRole('dialog', { name: 'Recipe saved' })
    const all = await db.ingredientLines.toArray()
    expect(all.filter((l) => /fish sauce/.test(l.rawText))).toHaveLength(3)
    expect(all.filter((l) => /fish sauce/.test(l.rawText) && l.itemId !== undefined)).toEqual([])
  })
})
