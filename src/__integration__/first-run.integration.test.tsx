// First run: onboarding, staples seeded into the pantry, starter recipes on the rotation, Week tab with the tray hint.
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { renderApp, tab } from './helpers'

describe('first run', () => {
  it('walks through onboarding, seeds the ticked staples and lands on an empty Week board', async () => {
    const { user } = renderApp()

    expect(await screen.findByText('Step 1 of 4')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('heading', { name: 'What do you keep at home?' })).toBeTruthy()
    const salt = screen.getByRole('checkbox', { name: 'Salt' }) as HTMLInputElement
    expect(salt.checked).toBe(true)
    // The common items come first and ticked, the unusual ones last and unticked (audit N40).
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[]
    expect(boxes[0]).toBe(salt)
    expect((screen.getByRole('checkbox', { name: 'Lard' }) as HTMLInputElement).checked).toBe(false)
    expect(boxes.map((b) => b.checked)).toEqual([...boxes].map((b) => b.checked).sort((a, b) => Number(b) - Number(a)))
    await user.click(salt)
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('heading', { name: 'How long do you cook?' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Next' }))

    // Starter recipes: all seven ticked; untick Friday's tray bake.
    expect(await screen.findByRole('heading', { name: 'Your first week' })).toBeTruthy()
    const traybake = screen.getByRole('checkbox', { name: /^Sausage and potato tray bake/ }) as HTMLInputElement
    expect(traybake.checked).toBe(true)
    await user.click(traybake)
    await user.click(screen.getByRole('button', { name: 'Start planning' }))

    // Week tab, on a Wednesday: Wednesday has its starter; Monday is over, so it stays free. Friday has none.
    expect(await screen.findByRole('group', { name: /^Wednesday\b.*Creamy tomato pasta/ })).toBeTruthy()
    expect(screen.getByRole('group', { name: /^Monday\b.*Free day/ })).toBeTruthy()
    expect(tab('Week').getAttribute('aria-current')).toBe('page')
    // Friday's starter is unticked: a suggestion may take its place, never a planned card.
    expect(screen.queryByRole('group', { name: /^Friday\b.*Sausage/ })).toBeNull()
    const recipes = await db.recipes.toArray()
    expect(recipes.map((r) => r.title).sort()).toHaveLength(6)
    expect(recipes.find((r) => r.title === 'Air-fryer lemon salmon with couscous')?.tags).toMatchObject({ device: 'airFryer', effort: 'quick' })
    const slots = await db.rotationSlots.toArray()
    expect(slots.filter((s) => s.recipeIds.length).map((s) => s.weekday).sort()).toEqual([1, 2, 3, 4, 6, 7])
    expect((await db.ingredientLines.toArray()).every((l) => l.itemId)).toBe(true)

    // The DB holds the staples that stayed ticked, not the unticked one.
    const rows = await db.pantryItems.toArray()
    const ids = rows.map((r) => r.itemId)
    expect(ids).toContain('olive_oil')
    expect(ids).not.toContain('salt')
    expect(rows.every((r) => r.state === 'in stock' && r.isStaple)).toBe(true)
    expect((await db.settings.get('app'))?.onboardingDone).toBe(true)

    // ... and the Pantry tab shows them.
    await user.click(tab('Pantry'))
    expect(await screen.findByRole('switch', { name: /^Olive oil: In stock/ })).toBeTruthy()
    expect(screen.queryByRole('switch', { name: /^Salt:/ })).toBeNull()
  })

  it('Skip finishes onboarding at once and it does not come back', async () => {
    const { user, unmount } = renderApp()
    await user.click(await screen.findByRole('button', { name: 'Skip' }))
    expect(await screen.findByText('Drag a favourite onto a day.')).toBeTruthy()
    unmount()
    renderApp()
    expect(await screen.findByRole('navigation')).toBeTruthy()
  })

  it('a double tap on the last step adds the starters once', async () => {
    const { user } = renderApp()
    for (const step of [2, 3, 4]) {
      await user.click(await screen.findByRole('button', { name: 'Next' }))
      await screen.findByText(`Step ${step} of 4`)
    }
    await user.dblClick(screen.getByRole('button', { name: 'Start planning' }))
    await screen.findByRole('navigation')
    await new Promise((r) => setTimeout(r, 300)) // a second run would still be writing
    expect(await db.recipes.count()).toBe(7)
  })
})
