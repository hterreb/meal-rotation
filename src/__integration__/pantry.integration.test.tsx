// Pantry: an item that is out can be removed, with Undo (audit N45). The fridge limit is a native radio group (audit N51).
import { screen, waitFor, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { db } from '../db/db'
import { BOARD, renderApp, seed, tab } from './helpers'

it('an item that is out can be removed, and Undo brings it back', async () => {
  await seed({ ...BOARD, pantry: [['milk', 'in stock'], ['butter', 'in stock']] })
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Pantry' }))
  await user.click(await screen.findByRole('switch', { name: /^Milk: In stock/ }))
  expect(screen.queryByRole('button', { name: 'Remove Butter from the pantry' })).toBeNull()
  await user.click(await screen.findByRole('button', { name: 'Remove Milk from the pantry' }))
  await waitFor(() => expect(screen.queryByRole('switch', { name: /^Milk/ })).toBeNull())
  const toast = (await screen.findByText('Milk removed from the pantry')).closest<HTMLElement>('[role="status"]')!
  await user.click(within(toast).getByRole('button', { name: 'Undo' }))
  await screen.findByRole('switch', { name: /^Milk: Out/ })
  expect(tab('Pantry').getAttribute('aria-current')).toBe('page')
})

it('the fridge limit is one tab stop, and the arrow keys change it', async () => {
  await seed(BOARD)
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Settings' }))
  const normal = await screen.findByRole('radio', { name: /^Normal/ })
  normal.focus()
  await user.keyboard('{ArrowRight}')
  await waitFor(async () => expect((await db.settings.get('app'))?.fridgeDays).toBe(4))
  await screen.findByRole('radio', { name: /^Relaxed/, checked: true })
})
