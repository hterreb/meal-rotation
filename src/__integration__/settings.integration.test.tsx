// Settings: switching the language re-renders the UI in German and the choice is stored.
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { BOARD, renderApp, seed } from './helpers'

describe('settings', () => {
  it('Deutsch re-renders tabs, week actions and day names, sets <html lang> and persists', async () => {
    await seed(BOARD)
    const { user, unmount } = renderApp()
    await screen.findByRole('group', { name: /^Monday\b.*Spinach lasagne/ })

    await user.click(screen.getByRole('button', { name: 'Settings' }))
    const settings = await screen.findByRole('dialog', { name: 'Settings' })
    await user.selectOptions(within(settings).getByLabelText('Language'), 'de')

    expect(await screen.findByRole('dialog', { name: 'Einstellungen' })).toBeTruthy()
    await waitFor(() => expect(document.documentElement.lang).toBe('de'))
    await user.click(screen.getByRole('button', { name: 'Schließen' }))

    const nav = screen.getByRole('navigation')
    for (const name of ['Woche', 'Rezepte']) expect(within(nav).getByRole('button', { name })).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Diese Woche einkaufen' })).toBeTruthy()
    expect(screen.getByRole('group', { name: /^Montag\b.*Spinach lasagne/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Shop this week' })).toBeNull()

    expect((await db.settings.get('app'))?.language).toBe('de')
    unmount()
    renderApp()
    expect(await screen.findByRole('button', { name: 'Diese Woche einkaufen' })).toBeTruthy()
    await waitFor(() => expect(document.documentElement.lang).toBe('de'))
  })

  it('follows the browser language when none is chosen', async () => {
    Object.defineProperty(navigator, 'language', { value: 'de-DE', configurable: true })
    await seed({ ...BOARD, language: undefined })
    renderApp()
    expect(await screen.findByRole('button', { name: 'Diese Woche einkaufen' })).toBeTruthy()
  })
})
