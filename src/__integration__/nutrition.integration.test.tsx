// Nutrition: off by default (no label); switching it on shows the statement, a label on the card and the table on the recipe screen.
// Uses the real items.json and the real CoFID table.
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { goTab, mockApi, renderApp, seed, type Seed } from './helpers'

const SEED: Seed = {
  recipes: [
    { title: 'Spinach lasagne', servings: 4, lines: [['300 g spinach', 'spinach', 300, 'g'], ['50 g parmesan', 'parmesan', 50, 'g'], ['2 tbsp olive oil', 'olive_oil', 2, 'tbsp'], ['salt to taste', 'salt']] },
    { title: 'Mystery stew', servings: 4, lines: [['1 handful zorp', undefined, 1, 'handful']] },
  ],
  suggestionsOn: false,
}
const LABEL = /^(Light|Medium|Rich)\. About \d+ kilocalories per serving\.$/

describe('nutrition', () => {
  it('is off by default: no label on the grid and no section on the recipe screen', async () => {
    await seed(SEED)
    const { user } = renderApp()
    await goTab(user, 'Recipes')
    await screen.findByRole('button', { name: /Spinach lasagne/ })
    expect(screen.queryByRole('img', { name: LABEL })).toBeNull()
    await user.click(screen.getByRole('button', { name: /Spinach lasagne/ }))
    await screen.findByRole('dialog', { name: 'Spinach lasagne' })
    expect(screen.queryByText('Nutrition per serving')).toBeNull()
  })

  it('switching on shows the statement, then a label and the table; a stew without data gets nothing', async () => {
    await seed(SEED)
    const { user } = renderApp()
    await user.click(await screen.findByRole('button', { name: 'Settings' }))
    const settings = await screen.findByRole('dialog', { name: 'Settings' })
    await user.click(within(settings).getByRole('switch', { name: /Nutrition labels/ }))
    expect(await within(settings).findByText(/General guidance for healthy adults, based on your planned dinners/)).toBeTruthy()
    expect(within(settings).getByText(/does not replace advice from a doctor or dietitian/)).toBeTruthy()
    expect(within(settings).getByRole('switch', { name: /Hide calories everywhere/ })).toBeTruthy()
    expect((await db.settings.get('app'))?.nutrition.enabled).toBe(true)
    // Balanced order is off until the household says yes (expert review Q13).
    expect((await db.settings.get('app'))?.nutrition.balancedOrder).toBe(false)
    await user.click(within(settings).getByRole('button', { name: 'Balance the order' }))
    await waitFor(async () => expect((await db.settings.get('app'))?.nutrition.balancedOrder).toBe(true))
    await user.click(within(settings).getByRole('button', { name: 'Close' }))

    await goTab(user, 'Recipes')
    const card = await screen.findByRole('button', { name: /Spinach lasagne/ })
    const label = await within(card).findByRole('img', { name: LABEL })
    expect(label).toBeTruthy()
    expect(within(screen.getByRole('button', { name: /Mystery stew/ })).queryByRole('img')).toBeNull()

    await user.click(card)
    const sheet = await screen.findByRole('dialog', { name: 'Spinach lasagne' })
    expect(await within(sheet).findByText('Nutrition per serving')).toBeTruthy()
    for (const m of ['Energy', 'Fat', 'Saturates', 'Sugars', 'Salt']) expect(within(sheet).getByRole('rowheader', { name: m })).toBeTruthy()
    expect(within(sheet).getByText(/Estimated from the ingredients\. Table: CoFID/)).toBeTruthy()
    expect(within(sheet).getByText('Salt to taste is counted as 0.5 g per serving.')).toBeTruthy()
  })

  it('hide calories keeps the label and drops the numbers; corrected values are marked as the user\'s and can be reset', async () => {
    await seed(SEED)
    await db.settings.update('app', { nutrition: { enabled: true, showCaloriesOnCards: true, hideCalories: true, balancedOrder: true, checksOff: [] } })
    const { user } = renderApp()
    await goTab(user, 'Recipes')
    const card = await screen.findByRole('button', { name: /Spinach lasagne/ })
    expect(await within(card).findByRole('img', { name: /^(Light|Medium|Rich)\.$/ })).toBeTruthy()
    expect(within(card).queryByText(/kcal/)).toBeNull()

    await user.click(card)
    const sheet = await screen.findByRole('dialog', { name: 'Spinach lasagne' })
    await user.click(await within(sheet).findByRole('button', { name: 'Correct the values' }))
    const edit = await screen.findByRole('dialog', { name: 'Nutrition per serving' })
    await user.type(within(edit).getByLabelText('Fat (g)'), '30')
    await user.click(within(edit).getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect((await db.recipes.get('r1'))?.userNutrition).toEqual({ fat: 30 }))
    expect(await within(sheet).findByText('Your values.')).toBeTruthy()

    await user.click(within(sheet).getByRole('button', { name: 'Correct the values' }))
    await user.click(await screen.findByRole('button', { name: 'Back to the estimate' }))
    await waitFor(async () => expect((await db.recipes.get('r1'))?.userNutrition).toBeUndefined())
    expect(await within(sheet).findByText(/Estimated from the ingredients/)).toBeTruthy()
  })

  it('not enough data names the lines that are not counted; Match again tries the AI link and the label follows', async () => {
    await seed(SEED)
    await db.settings.update('app', { nutrition: { enabled: true, showCaloriesOnCards: false, hideCalories: false, balancedOrder: false, checksOff: [] } })
    let quota = true
    const api = mockApi({
      '/api/link': (c) => quota
        ? { status: 503, json: { error: 'ai_quota_exhausted' } }
        : { json: { links: (c.body as { lines: { id: string }[] }).lines.map((l) => ({ id: l.id, itemId: 'spinach', confidence: 0.9 })) } },
    })
    const { user } = renderApp()
    await goTab(user, 'Recipes')
    await user.click(await screen.findByRole('button', { name: /Mystery stew/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Mystery stew' })
    expect(await within(sheet).findByText('Not enough data')).toBeTruthy()
    expect(within(sheet).getByText('Not matched to a food table: 1 handful zorp')).toBeTruthy()

    await user.click(within(sheet).getByRole('button', { name: 'Match ingredients again' }))
    expect((await within(sheet).findByRole('alert')).textContent).toMatch(/free matching limit is reached/)
    expect(api.to('/api/link')[0].body).toMatchObject({ lines: [{ text: 'zorp' }] })

    quota = false
    await user.click(within(sheet).getByRole('button', { name: 'Match ingredients again' }))
    expect(await within(sheet).findByText('Matched 1 of 1 lines.')).toBeTruthy()
    await waitFor(async () => expect((await db.ingredientLines.where('recipeId').equals('r2').first())?.itemId).toBe('spinach'))
    expect(await within(sheet).findByRole('rowheader', { name: 'Energy' })).toBeTruthy()
    expect(within(sheet).queryByRole('button', { name: 'Match ingredients again' })).toBeNull()
  })
})
