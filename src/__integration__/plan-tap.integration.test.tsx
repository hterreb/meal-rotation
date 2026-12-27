// Planning without dragging: the card menu offers Move or swap, No cooking this day, Take off the plan; every change has an Undo toast.
// (The drag itself is covered by the browser E2E tests.)
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { renderApp, seed, type Seed } from './helpers'

const BOARD: Seed = {
  recipes: [
    { title: 'Spinach lasagne', time: 60, effort: 'slow', servings: 4, days: [1] },
    { title: 'Fish tacos', time: 25, effort: 'quick', servings: 4, days: [2] },
    { title: 'Lemon chicken', time: 45, effort: 'normal', servings: 4, days: [4] },
    { title: 'Chickpea dal', time: 30, effort: 'quick', servings: 4 },
  ],
  suggestionsOn: false,
}

const day = (name: string, rest: string) => screen.findByRole('group', { name: new RegExp(`^${name}\\b.*${rest}`) })
// waitFor, not findAllBy: another role=status region can exist before the Undo toast does.
const toast = (text: string | RegExp) =>
  waitFor(() => {
    const el = screen.queryAllByRole('status').find((s) => s.textContent && (typeof text === 'string' ? s.textContent.includes(text) : text.test(s.textContent)) && within(s).queryByRole('button', { name: /^Undo/ }))
    if (!el) throw new Error(`no undo toast with ${text}`)
    return el
  })
const todayPlan = async () => (await db.weekPlans.get('2026-12-14'))!.days

async function open() {
  await seed(BOARD)
  const r = renderApp()
  await day('Monday', 'Spinach lasagne')
  return r
}

describe('tap alternatives', () => {
  it('Move to a free day, then Undo', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Menu for Spinach lasagne' }))
    await user.click(await screen.findByRole('button', { name: 'Move or swap…' }))
    const move = await screen.findByRole('dialog', { name: 'Move Spinach lasagne to' })
    await user.click(within(move).getByRole('button', { name: /^Friday/ }))

    await day('Friday', 'Spinach lasagne')
    await day('Monday', 'Free day')
    expect((await todayPlan()).find((d) => d.weekday === 5)?.recipeId).toBe('r1')
    await user.click(within(await toast('moved to Friday')).getByRole('button', { name: /^Undo/ }))
    await day('Monday', 'Spinach lasagne')
    await day('Friday', 'Free day')
  })

  it('Swap with another planned day', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Menu for Spinach lasagne' }))
    await user.click(await screen.findByRole('button', { name: 'Move or swap…' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Move Spinach lasagne to' })).getByRole('button', { name: /^Tuesday/ }))

    await day('Monday', 'Fish tacos')
    await day('Tuesday', 'Spinach lasagne')
    const days = await todayPlan()
    expect([days[0].recipeId, days[1].recipeId]).toEqual(['r2', 'r1'])
  })

  it('Skip marks the day "No cooking", Undo restores it; a skipped day is persisted as skipped', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Menu for Spinach lasagne' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Spinach lasagne' })).getByRole('button', { name: 'No cooking this day' }))
    await day('Monday', 'No cooking')
    expect((await todayPlan())[0]).toMatchObject({ weekday: 1, status: 'skipped' })

    await user.click(within(await toast('Monday skipped')).getByRole('button', { name: /^Undo/ }))
    await day('Monday', 'Spinach lasagne')
    expect((await todayPlan())[0]).toMatchObject({ weekday: 1, recipeId: 'r1', status: 'planned' })
  })

  it('Remove empties the day but the recipe stays in the library and in the rotation', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Menu for Fish tacos' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Fish tacos' })).getByRole('button', { name: 'Take off the plan' }))
    await day('Tuesday', 'Free day')
    expect(await db.recipes.get('r2')).toBeTruthy()
  })

  it('a favourites-tray card offers a day to plan it on', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: /favourites/i, expanded: false }))
    const tray = screen.getByRole('region', { name: 'Favourites' })
    await user.click(await within(tray).findByRole('button', { name: 'Menu for Chickpea dal' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Plan Chickpea dal on' })).getByRole('button', { name: /^Friday/ }))
    await day('Friday', 'Chickpea dal')
    await waitFor(async () => expect((await todayPlan()).find((d) => d.weekday === 5)?.recipeId).toBe('r4'))
  })

  it('Escape closes the menu without a change', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Menu for Spinach lasagne' }))
    expect(await screen.findByRole('dialog', { name: 'Spinach lasagne' })).toBeTruthy()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await day('Monday', 'Spinach lasagne')
  })
})
