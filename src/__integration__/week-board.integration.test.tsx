// The week board (audit N30, N31, N32, N33, N43): one forecast note, the toast under a sheet, a failed save, long times.
import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { db } from '../db/db'
import { BOARD, renderApp, seed } from './helpers'

const day = (name: string, rest: string) => screen.findByRole('group', { name: new RegExp(`^${name}\\b.*${rest}`) })
/** The toast, not the Undo button of a skipped day card. */
const toast = () => document.querySelector('.toast')

async function open() {
  await seed(BOARD)
  const r = renderApp()
  await day('Thursday', 'Lemon chicken')
  return r
}

describe('week board', () => {
  it('shows the forecast note once, keeps it on each card for screen readers, and no first-week hint', async () => {
    const { user } = await open()
    expect(screen.queryByText(/Your first week will show up here/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Go to the next week' }))
    expect(await day('Monday', 'Spinach lasagne.*From your rotation\\. It may still move\\.')).toBeTruthy()
    expect((await day('Thursday', 'Lemon chicken')).getAttribute('aria-label')).toContain('It may still move.')
    expect(screen.getAllByText('From your rotation. It may still move.')).toHaveLength(1)
  })

  it('closes the Undo toast when a sheet opens', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Menu for Lemon chicken' }))
    await user.click(await screen.findByRole('button', { name: 'No cooking this day' }))
    await waitFor(() => expect(toast()?.textContent).toContain('Undo'))
    await user.click(screen.getByRole('button', { name: 'Shop this week' }))
    await waitFor(() => expect(toast()).toBeNull())
  })

  it('says that a save failed', async () => {
    const { user } = await open()
    const spy = vi.spyOn(db.weekPlans, 'put').mockRejectedValue(new Error('full'))
    await user.click(screen.getByRole('button', { name: 'Menu for Lemon chicken' }))
    await user.click(await screen.findByRole('button', { name: 'No cooking this day' }))
    expect(await screen.findByText('That did not work. Try again.')).toBeTruthy()
    spy.mockRestore()
  })

  it('writes times from an hour on in hours and minutes', async () => {
    await seed({ recipes: [{ title: 'Roast', time: 105, days: [4] }, { title: 'Stew', time: 60, days: [5] }, { title: 'Soup', time: 45, days: [6] }] })
    renderApp()
    expect(await day('Thursday', 'Roast, 1 h 45 min')).toBeTruthy()
    expect(await day('Friday', 'Stew, 1 h\\b')).toBeTruthy()
    expect(await day('Saturday', 'Soup, 45 min')).toBeTruthy()
  })
})
