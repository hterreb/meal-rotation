// Every way to lose a leftover has Undo (audit N46), and a closed menu or sheet gives the focus back to what opened it (audit N50).
import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import type { Leftover } from '../db/types'
import { BOARD, renderApp, seed } from './helpers'

const lo = (id: string, title: string, portionsLeft: number, eatBy?: string): Leftover => ({
  id, batchId: id, title, portionsLeft, place: eatBy ? 'fridge' : 'freezer', cookedOn: '2026-12-01', storedOn: '2026-12-01', eatBy, guidanceEatBy: eatBy, eatByOrigin: 'guidance',
})
const openTitles = async () => (await db.leftovers.toArray()).filter((l) => !l.closedAt).map((l) => `${l.title} ${l.portionsLeft}`).sort()

async function openApp() {
  const r = renderApp()
  await screen.findByRole('group', { name: /^Monday\b.*Spinach lasagne/ })
  return r
}

beforeEach(async () => {
  await seed(BOARD)
})

describe('leftovers: Undo', () => {
  const ALL = ['Chili 1', 'Old rice 2', 'Old soup 3']
  async function leftoversTab() {
    await db.leftovers.bulkPut([lo('a', 'Chili', 1), lo('b', 'Old rice', 2, '2026-12-05'), lo('c', 'Old soup', 3, '2026-12-06')])
    const r = await openApp()
    await r.user.click(screen.getByRole('button', { name: 'Leftovers' }))
    await screen.findByRole('button', { name: 'Chili' })
    return r
  }
  async function undo(user: Awaited<ReturnType<typeof openApp>>['user'], message: string) {
    const toast = (await screen.findByText(message)).closest<HTMLElement>('[role="status"]')!
    await user.click(within(toast).getByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect(await openTitles()).toEqual(ALL))
  }

  it('after Clear all, all of them come back', async () => {
    const { user } = await leftoversTab()
    await user.click(screen.getByRole('button', { name: 'Clear all' }))
    await waitFor(async () => expect(await openTitles()).toEqual(['Chili 1']))
    await undo(user, '2 leftovers thrown away')
  })

  it('after the last Ate 1 in the list', async () => {
    const { user } = await leftoversTab()
    await user.click(screen.getByRole('button', { name: 'Ate 1' }))
    await waitFor(async () => expect(await openTitles()).not.toContain('Chili 1'))
    await undo(user, '1 portion eaten: Chili')
  })

  it.each([['Throw away', 'Chili thrown away'], ['Ate 1', '1 portion eaten: Chili']])('after %s on the detail screen', async (button, message) => {
    const { user } = await leftoversTab()
    await user.click(screen.getByRole('button', { name: 'Chili' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Chili' })).getByRole('button', { name: button }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await undo(user, message)
  })
})

describe('focus goes back to the opener', () => {
  it('after a day menu, and after a sheet that the menu opened', async () => {
    const { user } = await openApp()
    const opener = screen.getByRole('button', { name: 'Menu for Lemon chicken' })
    opener.focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('dialog')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(opener)

    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('button', { name: /^Open recipe/ }))
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Lemon chicken' })).toBeTruthy())
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(opener)
  })

  it('after a recipe sheet', async () => {
    const { user } = await openApp()
    await user.click(screen.getByRole('button', { name: 'Recipes' }))
    const opener = await screen.findByRole('button', { name: /^Add recipe/ })
    await user.click(opener)
    await screen.findByRole('dialog')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(opener)
  })
})
