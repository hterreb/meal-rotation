// Nutrition on the Week tab (nutrition spec §6-§8): score row, checks list, capsule on cards, one swap proposal with Undo.
// Ratings come from the user's own values (userNutrition), so the labels do not depend on the food tables.
import { render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db } from '../db/db'
import type { NutritionValues } from '../db/types'
import { PastWeekView } from '../features/history'
import { balanceFrom } from '../features/nutrition'
import { rateRecipe } from '../domain/nutrition'
import { renderApp, seed, type Seed } from './helpers'

// Red per 100 g on 250 g: fat, saturates, salt; plus energy over 800 kcal. Score 2.
const RICH: Partial<NutritionValues> = { energyKcal: 900, fat: 50, saturates: 15, sugars: 4, salt: 4, servingWeight: 250 }
const LIGHT: Partial<NutritionValues> = { energyKcal: 400, fat: 5, saturates: 1, sugars: 4, salt: 0.5, servingWeight: 400, fibre: 10 }

// Wed, Thu, Fri are planned (today is Wednesday 16 December 2026); Chickpea dal is in no list.
const BOARD: Seed = {
  recipes: [
    { title: 'Homemade pizza', servings: 4, effort: 'quick', days: [3] },
    { title: 'Spinach lasagne', servings: 4, effort: 'quick', days: [4] },
    { title: 'Cheese gratin', servings: 4, effort: 'quick', days: [5] },
    { title: 'Chickpea dal', servings: 4, effort: 'quick' },
  ],
  suggestionsOn: true,
}

async function setUp(rows: Record<string, Partial<NutritionValues>>, on: boolean) {
  await seed(BOARD)
  for (const [id, userNutrition] of Object.entries(rows)) await db.recipes.update(id, { userNutrition })
  if (on) await db.settings.update('app', { nutrition: { enabled: true, showCaloriesOnCards: false, hideCalories: false, balancedOrder: true, checksOff: [] } })
  return renderApp()
}

const THREE_RICH = { r1: RICH, r2: RICH, r3: RICH, r4: LIGHT }
const day = (name: string, rest: string) => screen.findByRole('group', { name: new RegExp(`^${name}\\b.*${rest}`) })

describe('nutrition on the week', () => {
  it('feature off: no score row, no checks, no capsule on a day card', async () => {
    await setUp(THREE_RICH, false)
    const wed = await day('Wednesday', 'Homemade pizza')
    expect(within(wed).queryByRole('img')).toBeNull()
    expect(screen.queryByText('Based on your planned dinners.')).toBeNull()
    expect(screen.queryByRole('button', { name: /checks/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Swap Wednesday/ })).toBeNull()
  })

  it('three labelled dinners: score, label, split and the checks count; the count opens the list', async () => {
    const { user } = await setUp(THREE_RICH, true)
    expect(await screen.findByText('2.0')).toBeTruthy()
    expect(screen.getByText('0 light, 0 medium, 3 rich')).toBeTruthy()
    expect(screen.getByText('Based on your planned dinners.')).toBeTruthy()
    // the card carries its label, compact, with the word in the accessible name
    const wed = await day('Wednesday', 'Homemade pizza')
    expect(within(wed).getByRole('img', { name: /^Rich\./ })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /of 6 balance checks/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Balance checks' })
    expect(within(sheet).getAllByRole('listitem')).toHaveLength(6)
    expect(within(sheet).getByText(/^Fish: at least one fish dinner/)).toBeTruthy()
    expect(within(sheet).getAllByText(/^(Met|Open)$/)).toHaveLength(6)
    await user.click(within(sheet).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: 'Balance checks' })).toBeNull()
  })

  it('fewer than three labelled dinners: no score, the checks still show', async () => {
    await setUp({ r1: RICH, r2: RICH }, true) // the third dinner has no label
    expect(await screen.findByText('Not enough dinners to score')).toBeTruthy()
    expect(screen.queryByText('2.0')).toBeNull()
    expect(screen.getByRole('button', { name: /of 6 balance checks/ })).toBeTruthy()
  })

  it('a swap is proposed in a Rich week; accepting replaces the day and Undo brings it back; dismissing stores the dismissal', async () => {
    const { user } = await setUp(THREE_RICH, true)
    const accept = await screen.findByRole('button', { name: /^Swap Wednesday’s Homemade pizza for Chickpea dal\. Week 2\.0 to / })
    expect(accept.textContent).toMatch(/^Swap Wednesday’s Homemade pizza for Chickpea dal\? Week 2\.0 to \d+\.\d\.$/)
    // only one proposal at a time
    expect(screen.getAllByRole('button', { name: /^Swap \w+day’s/ })).toHaveLength(1)

    await user.click(accept)
    await day('Wednesday', 'Chickpea dal')
    await waitFor(async () => expect((await db.weekPlans.get('2026-12-14'))!.days.find((d) => d.weekday === 3)?.recipeId).toBe('r4'))
    const toast = await waitFor(() => {
      const el = screen.queryAllByRole('status').find((s) => within(s).queryByRole('button', { name: /^Undo/ }))
      if (!el) throw new Error('no undo toast')
      return el
    })
    await user.click(within(toast).getByRole('button', { name: /^Undo/ }))
    await day('Wednesday', 'Homemade pizza')
    expect((await db.weekPlans.get('2026-12-14'))!.days.find((d) => d.weekday === 3)?.recipeId).toBe('r1')

    // dismiss: stored as feedback for the proposed recipe and weekday
    await user.click(await screen.findByRole('button', { name: /^Dismiss the suggestion for Wednesday/ }))
    await waitFor(async () => expect((await db.suggestionFeedback.toArray()).filter((f) => f.outcome === 'dismissed' && f.recipeId === 'r4' && f.weekday === 3)).toHaveLength(1))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Swap Wednesday/ })).toBeNull())
  })

  it('Rotation view: split per weekday and the named gaps', async () => {
    const { user } = await setUp(THREE_RICH, true)
    await user.click(await screen.findByRole('button', { name: 'Rotation' }))
    expect(await screen.findByText('No fish dish among your favourites')).toBeTruthy()
    expect(screen.getAllByText('0 light, 0 medium, 1 rich').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Every dish on this day is Rich/).length).toBeGreaterThan(0)
  })
})

describe('a past week', () => {
  it('keeps its score and checks, read-only', async () => {
    const rating = (v: Partial<NutritionValues>) => rateRecipe(v as NutritionValues)
    const rated = { a: rating(LIGHT), b: rating(RICH), c: rating(RICH) }
    const recipes = new Map(['a', 'b', 'c'].map((id) => [id, { id, title: `Dish ${id}`, steps: [], sourceType: 'manual' as const, tags: {} }]))
    const balance = balanceFrom({ ratingOf: (id) => rated[id as 'a'], factsOf: () => undefined, recipes: [...recipes.values()], leftovers: [], checksOff: [] })
    const days = [1, 2, 3].map((weekday, i) => ({ weekday: weekday as 1, recipeId: 'abc'[i], status: 'cooked' as const }))
    render(<PastWeekView week={{ weekStart: '2026-12-07', stage: 'past', plan: { weekStart: '2026-12-07', days, stage: 'past', closed: true } }} todayKey="2026-12-16" locale="en-GB" recipes={recipes} leftovers={new Map()} batches={[]} balance={balance} onOpenRecipe={() => {}} onToast={() => {}} />)
    expect(await screen.findByText('4.7')).toBeTruthy()
    expect(screen.getByText('1 light, 0 medium, 2 rich')).toBeTruthy()
    expect(screen.getByRole('button', { name: /of 6 balance checks/ })).toBeTruthy()
  })
})
