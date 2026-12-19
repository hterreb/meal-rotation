// Use-it-up leftover suggestions show on the current and the next week (weeks spec §5), not further out. Accepting one on next week is a fixed day.
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { BOARD, renderApp, seed } from './helpers'

const NEXT = '2026-12-21'

async function open() {
  await seed({ ...BOARD, suggestionsOn: true })
  await db.leftovers.put({ id: 'lo1', batchId: 'b1', title: 'Frozen chili', place: 'freezer', portionsLeft: 2, cookedOn: '2026-11-01', storedOn: '2026-11-01', frozenOn: '2026-11-01', eatByOrigin: 'guidance' })
  const r = renderApp()
  await screen.findByRole('group', { name: /^Monday\b.*Spinach lasagne/ })
  return r
}
const accept = (day: string) => screen.findByRole('button', { name: `Plan leftover Frozen chili on ${day}` })

describe('use-it-up leftovers on next week', () => {
  it('suggests on next week, stores the accepted day as fixed, and Undo restores it', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Go to the next week' }))
    await user.click(await accept('Sunday'))
    await screen.findByRole('group', { name: /^Sunday\b.*Frozen chili/ })
    const row = await db.weekPlans.get(NEXT)
    expect(row?.days.find((d) => d.weekday === 7)?.leftoverId).toBe('lo1')
    const toast = await waitFor(() => {
      const el = screen.queryAllByRole('status').find((s) => within(s).queryByRole('button', { name: /^Undo/ }))
      if (!el) throw new Error('no undo toast')
      return el
    })
    await user.click(within(toast).getByRole('button', { name: /^Undo/ }))
    await waitFor(async () => expect(await db.weekPlans.get(NEXT)).toBeUndefined())
  })

  it('shows none two weeks ahead', async () => {
    const { user } = await open()
    const next = screen.getByRole('button', { name: 'Go to the next week' })
    await user.click(next)
    await accept('Sunday')
    await user.click(next)
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Plan leftover/ })).toBeNull())
  })
})
