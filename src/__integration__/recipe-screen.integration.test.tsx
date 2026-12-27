// The recipe screen: compact ingredient links, typing in storage and tags, the Bring! fallback and "Match again".
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { goTab, mockApi, renderApp, seed } from './helpers'

async function openRecipe(lines: [string, string?, number?, string?][]) {
  await seed({ recipes: [{ title: 'Soup', servings: 2, lines }], suggestionsOn: false })
  const { user } = renderApp()
  await goTab(user, 'Recipes')
  await user.click(await screen.findByRole('button', { name: /^S?Soup/ }))
  return { user, detail: await screen.findByRole('dialog', { name: 'Soup' }) }
}

describe('recipe screen', () => {
  it('shows a link only where it adds something, and all of them on Edit links', async () => {
    mockApi({})
    const { user, detail } = await openRecipe([['1 lemon', 'lemon', 1], ['200 ml coconut milk', 'milk', 200, 'ml']])
    const links = () => within(detail).queryAllByRole('button', { name: /^Change item for/ }).map((b) => b.textContent)
    expect(links()).toEqual(['Milk'])
    await user.click(within(detail).getByRole('button', { name: 'Edit links' }))
    expect(links()).toEqual(['Lemon', 'Milk'])
  })

  it('lets the room temperature days be emptied and typed again', async () => {
    mockApi({})
    const { user, detail } = await openRecipe([['salt', 'salt']])
    await user.click(within(detail).getByRole('button', { name: 'Storage' }))
    await user.click(within(detail).getByRole('switch'))
    const days = await within(detail).findByRole('spinbutton')
    await user.clear(days)
    expect(days).toHaveProperty('value', '')
    await user.type(days, '3')
    await waitFor(async () => expect((await db.recipes.get('r1'))?.roomTempDays).toBe(3))
    await user.clear(days)
    await user.click(within(detail).getByText('Days at room temperature').closest('.r-storage') as HTMLElement)
    await waitFor(() => expect(days).toHaveProperty('value', '3'))
  })

  it('saves a tag on blur, not per key, and keeps it when the sheet closes at once', async () => {
    mockApi({})
    const { user, detail } = await openRecipe([['salt', 'salt']])
    await user.click(within(detail).getByRole('button', { name: 'Edit tags' }))
    const main = within(detail).getByLabelText('Main ingredient')
    await user.type(main, 'beans')
    expect((await db.recipes.get('r1'))?.tags.mainIngredient).toBeUndefined()
    await user.click(within(detail).getByRole('button', { name: 'Quick' })) // blur, then another tag change
    await waitFor(async () => expect((await db.recipes.get('r1'))?.tags).toEqual({ mainIngredient: 'beans', effort: 'quick' }))
    await user.type(within(detail).getByLabelText('Cuisine'), 'thai')
    await user.keyboard('{Escape}')
    await waitFor(async () => expect((await db.recipes.get('r1'))?.tags.cuisine).toBe('thai'))
  })

  it('copies the ingredients and says why when Bring! fails', async () => {
    mockApi({ '/api/bring': { status: 500, json: { error: 'bad_request' } } })
    const { user, detail } = await openRecipe([['1 lemon', 'lemon', 1]])
    await user.click(within(detail).getByRole('button', { name: 'Send to Bring!' }))
    await within(detail).findByText(/We copied the ingredients/)
    expect(await navigator.clipboard.readText()).toBe('Soup\n1 lemon')
  })

  it('offers "Match ingredients again" once, without nutrition, and calls the AI only on the tap', async () => {
    const api = mockApi({ '/api/link': (c) => ({ json: { links: (c.body as { lines: { id: string }[] }).lines.map((l) => ({ id: l.id, itemId: 'lemon', confidence: 0.9 })) } }) })
    const { user, detail } = await openRecipe([['1 yuzu']])
    const button = await within(detail).findByRole('button', { name: 'Match ingredients again' })
    expect(api.to('/api/link')).toHaveLength(0)
    await user.click(button)
    await within(detail).findByText('Matched 1 of 1 lines.')
    expect(within(detail).queryByRole('button', { name: 'Match ingredients again' })).toBeNull()
  })
})
