// Add a recipe by typing, pin it to a weekday, see it in This week, and watch the rotation advance over a week rollover.
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { db } from '../db/db'
import { goTab, renderApp, seed, mockApi } from './helpers'

/** Open Recipes > Add recipe > Type it in and fill the review form. */
async function typeRecipe(user: ReturnType<typeof renderApp>['user'], title: string, lines: [amount: string, unit: string, item: string][], time?: string) {
  await goTab(user, 'Recipes')
  await user.click(await screen.findByRole('button', { name: 'Add recipe' }))
  await user.click(await screen.findByRole('button', { name: 'Type it in' }))
  const review = await screen.findByRole('dialog', { name: 'Check the recipe' })
  await user.type(within(review).getByLabelText('Title'), title)
  for (const [i, [amount, unit, item]] of lines.entries()) {
    await user.click(within(review).getByRole('button', { name: 'Add ingredient' }))
    if (amount) await user.type(within(review).getAllByLabelText('Amount')[i], amount)
    if (unit) await user.type(within(review).getAllByLabelText('Unit')[i], unit)
    await user.type(within(review).getAllByLabelText('Ingredient', { exact: true })[i], item)
  }
  if (time) await user.type(within(review).getByLabelText('Total time (min)'), time)
  await user.click(within(review).getByRole('button', { name: 'Save recipe' }))
  const saved = await screen.findByRole('dialog', { name: 'Recipe saved' })
  await user.click(within(saved).getByRole('button', { name: 'Done' }))
}

describe('recipes and rotation', () => {
  it('a typed recipe reaches the grid and the DB, with its ingredient lines matched to the catalog', async () => {
    mockApi({ '/api/tags': { json: { tags: { dishType: 'stew', effort: 'normal' } } }, '/api/link': { json: { links: [] } } })
    await seed({ recipes: [], suggestionsOn: false })
    const { user } = renderApp()
    await typeRecipe(user, 'Weeknight chilli', [['400', 'g', 'minced beef'], ['', '', 'onion']], '40')

    expect(await screen.findByRole('button', { name: /Weeknight chilli/ })).toBeTruthy()
    const [recipe] = await db.recipes.toArray()
    expect(recipe).toMatchObject({ title: 'Weeknight chilli', sourceType: 'manual', totalTime: 40 })
    const lines = await db.ingredientLines.where('recipeId').equals(recipe.id).toArray()
    expect(lines).toHaveLength(2)
    const beef = lines.find((l) => /beef/.test(l.rawText))!
    expect(beef).toMatchObject({ quantity: 400, unit: 'g' })
    expect(lines.find((l) => /onion/.test(l.rawText))?.itemId).toBe('onion') // matched by the real matcher
  })

  it('a weekday chip puts the recipe on that weekday\'s rotation; This week shows it when the day is still ahead', async () => {
    mockApi({ '/api/tags': { json: { tags: {} } }, '/api/link': { json: { links: [] } } })
    await seed({ recipes: [], suggestionsOn: false })
    const { user } = renderApp()
    await typeRecipe(user, 'Weeknight chilli', [['400', 'g', 'minced beef']], '40')

    await user.click(await screen.findByRole('button', { name: /Weeknight chilli/ }))
    const detail = await screen.findByRole('dialog', { name: 'Weeknight chilli' })
    // Today is Wednesday: Monday is over for this week, Thursday is still ahead.
    for (const day of ['Monday', 'Thursday']) {
      const chip = within(detail).getByRole('button', { name: day })
      expect(chip.getAttribute('aria-pressed')).toBe('false')
      await user.click(chip)
      await waitFor(() => expect(within(detail).getByRole('button', { name: day }).getAttribute('aria-pressed')).toBe('true'))
    }

    const slots = (await db.rotationSlots.toArray()).sort((a, b) => a.weekday - b.weekday)
    expect(slots.map((s) => [s.weekday, s.recipeIds.length])).toEqual([[1, 1], [4, 1]])

    await user.click(within(detail).getByRole('button', { name: 'Close' }))
    await goTab(user, 'Week')
    expect(await screen.findByRole('group', { name: /^Thursday\b.*Weeknight chilli/ })).toBeTruthy()
    // Monday already passed: the rotation holds it for next week, This week does not get it back-dated.
    expect(screen.getByRole('group', { name: /^Monday\b.*Free day/ })).toBeTruthy()
  })

  it('removing the chip takes the recipe out of the rotation again', async () => {
    await seed({ recipes: [{ title: 'Fish tacos', servings: 4, days: [2] }], suggestionsOn: false })
    const { user } = renderApp()
    await goTab(user, 'Recipes')
    await user.click(await screen.findByRole('button', { name: /Fish tacos/ }))
    const detail = await screen.findByRole('dialog', { name: 'Fish tacos' })
    const tuesday = within(detail).getByRole('button', { name: 'Tuesday' })
    expect(tuesday.getAttribute('aria-pressed')).toBe('true')
    await user.click(tuesday)
    await waitFor(async () => expect((await db.rotationSlots.toArray()).flatMap((s) => s.recipeIds)).toEqual([]))
  })

  it('a weekday with two recipes serves them in turn: the rotation advances across a week rollover', async () => {
    // Wed 16 Dec 2026: this week starts Mon 14 Dec. Monday serves A first, then B, then A again.
    await seed({
      recipes: [{ title: 'Recipe A', days: [1] }, { title: 'Recipe B', days: [1] }],
      suggestionsOn: false,
    })
    const first = renderApp()
    expect(await screen.findByRole('group', { name: /^Monday\b.*Recipe A/ })).toBeTruthy()
    expect((await db.rotationSlots.toArray())[0].nextIndex).toBe(0)
    first.unmount()

    // One week later the old week is closed (Monday's planned recipe counts as served and stays Unconfirmed) and the pointer moves on.
    vi.setSystemTime(new Date('2026-12-23T10:00:00'))
    renderApp()
    expect(await screen.findByRole('group', { name: /^Monday\b.*Recipe B/ })).toBeTruthy()
    const old = await db.weekPlans.get('2026-12-14')
    expect(old?.closed).toBe(true)
    expect(old?.days.find((d) => d.weekday === 1)?.status).toBe('planned')
    expect((await db.rotationSlots.toArray())[0].nextIndex).toBe(1)
  })

  it('a skipped Monday does not advance the rotation at rollover', async () => {
    await seed({ recipes: [{ title: 'Recipe A', days: [1] }, { title: 'Recipe B', days: [1] }], suggestionsOn: false })
    const first = renderApp()
    await first.user.click(await screen.findByRole('button', { name: 'Menu for Recipe A' }))
    await first.user.click(await screen.findByRole('button', { name: 'No cooking this day' }))
    expect(await screen.findByRole('group', { name: /^Monday\b.*No cooking/ })).toBeTruthy()
    first.unmount()

    vi.setSystemTime(new Date('2026-12-23T10:00:00'))
    renderApp()
    expect(await screen.findByRole('group', { name: /^Monday\b.*Recipe A/ })).toBeTruthy()
    expect((await db.rotationSlots.toArray())[0].nextIndex).toBe(0)
  })
})
