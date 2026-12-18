// First run: onboarding, staples seeded into the pantry, Week tab with the tray hint.
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { renderApp, tab } from './helpers'

describe('first run', () => {
  it('walks through onboarding, seeds the ticked staples and lands on an empty Week board', async () => {
    const { user } = renderApp()

    expect(await screen.findByText('Step 1 of 3')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('heading', { name: 'What do you keep at home?' })).toBeTruthy()
    const salt = screen.getByRole('checkbox', { name: 'Salt' }) as HTMLInputElement
    expect(salt.checked).toBe(true)
    await user.click(salt)
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('heading', { name: 'How long do you cook?' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Start planning' }))

    // Week tab with the tray hint
    expect(await screen.findByText('Drag a favourite onto a day.')).toBeTruthy()
    expect(tab('Week').getAttribute('aria-current')).toBe('page')
    const tray = screen.getByRole('region', { name: 'Favourites' })
    expect(await within(tray).findByText(/No favourites yet/)).toBeTruthy()
    expect(screen.getByRole('group', { name: /^Monday\b.*Free day/ })).toBeTruthy()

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
})
