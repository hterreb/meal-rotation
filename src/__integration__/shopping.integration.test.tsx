// Shop this week: pantry check -> merged list by aisle -> tick / remove / add -> shop done -> pantry; Send to Bring!.
import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { goTab, mockApi, renderApp, seed, STAPLES, type Seed } from './helpers'
import { navigations } from './setup'

const BRING_DEEPLINK = 'https://api.getbring.com/rest/bringrecipes/deeplink?url=https%3A%2F%2Fmeal.example.test%2Fbring%2Fx.sig&source=web&baseQuantity=1&requestedQuantity=1'

// Today is Wednesday 16 Dec 2026. Chilli (Wed) and Dal (Fri) both need onions; Chicken (Thu) is skipped in the test.
const WEEK: Seed = {
  recipes: [
    { title: 'Chilli', servings: 4, days: [3], lines: [['2 onions', 'onion', 2], ['2 tbsp olive oil', 'olive_oil', 2, 'tbsp'], ['300 g spinach', 'spinach', 300, 'g']] },
    { title: 'Dal', servings: 4, days: [5], lines: [['1 onion', 'onion', 1], ['1 tbsp olive oil', 'olive_oil', 1, 'tbsp'], ['rice', 'rice']] },
    { title: 'Lemon chicken', servings: 4, days: [4], lines: [['4 chicken thighs', 'chicken_thigh', 4]] },
  ],
  pantry: STAPLES,
  suggestionsOn: false,
}

const lineKeys = async () => (await db.shoppingLists.toArray()).flatMap((l) => l.lines.map((x) => x.itemId ?? x.text))

async function skipThursday(user: ReturnType<typeof renderApp>['user']) {
  await screen.findByRole('group', { name: /^Thursday\b.*Lemon chicken/ })
  await user.click(screen.getByRole('button', { name: 'Menu for Lemon chicken' }))
  await user.click(await screen.findByRole('button', { name: 'No cooking this day' }))
  await screen.findByRole('group', { name: /^Thursday\b.*No cooking/ })
}

async function shopThisWeek(user: ReturnType<typeof renderApp>['user'], outOf: string[] = ['Olive oil']) {
  await skipThursday(user)
  await user.click(await screen.findByRole('button', { name: 'Shop' }))
  const check = await screen.findByRole('dialog', { name: 'Still got these?' })
  await user.click(within(check).getByRole('button', { name: 'One week fewer' })) // these tests plan one week
  for (const name of outOf) await user.click(within(check).getByRole('button', { name: `We’re out of ${name}` }))
  await user.click(within(check).getByRole('button', { name: 'Build my list' }))
  await screen.findByRole('heading', { name: 'List', level: 1 })
  await screen.findAllByRole('button', { name: /^Tick / })
}

describe('shop this week', () => {
  beforeEach(async () => {
    await seed(WEEK)
  })

  it('asks only about pantry items the week needs, then builds one merged list by aisle without skipped days or in-stock items', async () => {
    const { user } = renderApp()
    await skipThursday(user)
    await user.click(screen.getByRole('button', { name: 'Shop' }))
    const check = await screen.findByRole('dialog', { name: 'Still got these?' })
    // Only pantry items that the (non-skipped) week needs are asked about.
    expect(within(check).getAllByRole('button', { name: /^We’re out of / }).map((b) => b.getAttribute('aria-label')).sort()).toEqual(['We’re out of Olive oil', 'We’re out of Rice'])
    // Opened on the current week: this week and next by default.
    expect(within(check).getByText('2 weeks')).toBeTruthy()
    await user.click(within(check).getByRole('button', { name: 'One week fewer' })) // these tests plan one week
    await user.click(within(check).getByRole('button', { name: 'We’re out of Olive oil' }))
    await user.click(within(check).getByRole('button', { name: 'Build my list' }))

    expect(await screen.findByRole('heading', { name: 'List', level: 1 })).toBeTruthy()
    await screen.findAllByRole('button', { name: /^Tick / })
    const produce = screen.getByRole('region', { name: 'Fruit & vegetables' })
    // Two recipes needing onions merge into one line with the summed amount, noting both recipes.
    const onions = within(produce).getAllByRole('button', { name: /^Tick Onion/ })
    expect(onions).toHaveLength(1)
    const onionRow = onions[0].closest('li')!
    expect(onionRow.textContent).toMatch(/3/)
    expect(onionRow.textContent).toMatch(/Chilli/)
    expect(onionRow.textContent).toMatch(/Dal/)
    expect(within(produce).getByRole('button', { name: 'Tick Spinach' })).toBeTruthy()
    // Olive oil was marked as out: it is on the list, merged across both recipes (2 + 1 tbsp). Rice stays in stock.
    const oil = screen.getByRole('button', { name: 'Tick Olive oil' }).closest('li')!
    expect(oil.textContent).toMatch(/3\s*tbsp/)
    expect(screen.queryByRole('button', { name: /Tick Rice/ })).toBeNull()
    // The skipped day's recipe is not on the list.
    expect(screen.queryByRole('button', { name: /Tick Chicken/ })).toBeNull()
    expect((await lineKeys()).sort()).toEqual(['olive_oil', 'onion', 'spinach'])
    // Aisle order
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings.indexOf('Fruit & vegetables')).toBeLessThan(headings.indexOf('Oils, vinegar & sauces'))
  })

  it('The default builds one two-week list from the current week and fixes next week', async () => {
    const { user } = renderApp()
    await skipThursday(user)
    await user.click(screen.getByRole('button', { name: 'Shop' }))
    const check = await screen.findByRole('dialog', { name: 'Still got these?' })
    // Opening and stepping build nothing and fix nothing.
    // Not count() === 0: the previous test's List-tab refresh can still land after the per-test clear.
    expect((await db.shoppingLists.toArray()).filter((l) => l.weeks === 2)).toHaveLength(0)
    expect(await db.weekPlans.filter((w) => w.stage === 'upcoming').count()).toBe(0)
    await user.click(within(check).getByRole('button', { name: 'Build my list' }))
    await screen.findByRole('heading', { name: 'List', level: 1 })
    await waitFor(async () => expect((await db.shoppingLists.toArray()).map((l) => l.weeks)).toEqual([2]))
    expect(await db.weekPlans.filter((w) => w.stage === 'upcoming').count()).toBe(1)
    expect(await screen.findByText(/This week and next/)).toBeTruthy()
  })

  it('tick, untick, remove and add an item, then mark the shop done: bought items are back in stock and leave the list', async () => {
    const { user } = renderApp()
    await shopThisWeek(user)

    await user.click(screen.getByRole('button', { name: 'Tick Olive oil' }))
    expect((await screen.findByRole('button', { name: 'Untick Olive oil' })).getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Untick Olive oil' }))
    expect((await screen.findByRole('button', { name: 'Tick Olive oil' })).getAttribute('aria-pressed')).toBe('false')
    await user.click(screen.getByRole('button', { name: 'Tick Olive oil' }))
    await screen.findByRole('button', { name: 'Untick Olive oil' })

    // Remove Spinach for good, add a typed item
    await user.click(screen.getByRole('button', { name: /^Remove Spinach/ }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Tick Spinach' })).toBeNull())
    await user.type(screen.getByLabelText('Add an item'), 'Coffee')
    await user.click(screen.getByRole('button', { name: /^Add$/ }))
    expect(await screen.findByRole('button', { name: 'Tick Coffee' })).toBeTruthy()

    // Olive oil is out in the pantry until the shop is done.
    expect((await db.pantryItems.get('olive_oil'))?.state).toBe('out')
    await user.click(screen.getByRole('button', { name: 'Mark shop as done' }))
    expect(await screen.findByText(/Shop done/)).toBeTruthy()
    await waitFor(async () => expect((await db.pantryItems.get('olive_oil'))?.state).toBe('in stock'))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Olive oil/ })).toBeNull())
    // Unticked lines stay.
    expect(await screen.findByRole('button', { name: 'Tick Onion' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Tick Coffee' })).toBeTruthy()
    expect((await lineKeys()).sort()).toEqual(['coffee', 'onion'])

    // Undo: the line is back, still ticked, and the pantry says out again.
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('button', { name: 'Untick Olive oil' })).toBeTruthy()
    expect((await db.pantryItems.get('olive_oil'))?.state).toBe('out')
    expect(screen.queryByText(/Shop done/)).toBeNull()
  })

  it('a removed line stays off the list when the list is refreshed', async () => {
    const { user } = renderApp()
    await shopThisWeek(user)
    await user.click(screen.getByRole('button', { name: /^Remove Spinach/ }))
    await goTab(user, 'Week')
    await goTab(user, 'List')
    await screen.findByRole('heading', { name: 'List', level: 1 })
    expect(screen.queryByRole('button', { name: 'Tick Spinach' })).toBeNull()
  })

  it('Copy as text puts only open items on the clipboard', async () => {
    const { user } = renderApp()
    await shopThisWeek(user)
    await user.click(screen.getByRole('button', { name: 'Tick Spinach' }))
    await screen.findByRole('button', { name: 'Untick Spinach' })
    await user.click(screen.getByRole('button', { name: 'Copy as text' }))
    expect(await screen.findByText('Copied. Paste it anywhere.')).toBeTruthy()
    const written = await navigator.clipboard.readText()
    expect(written).toMatch(/Onion/)
    expect(written).not.toMatch(/Spinach/)
  })
})

describe('Send to Bring!', () => {
  beforeEach(async () => {
    await seed(WEEK)
  })

  it('posts the merged "Item (amount unit)" lines with one serving and opens the deeplink; no Turnstile needed', async () => {
    const api = mockApi({ '/api/bring': { json: { pageUrl: 'https://meal.example.test/bring/x.sig', deeplink: BRING_DEEPLINK } } })
    const { user } = renderApp()
    await shopThisWeek(user)
    await user.click(screen.getByRole('button', { name: 'Tick Spinach' })) // a ticked line is not sent
    await screen.findByRole('button', { name: 'Untick Spinach' })

    await user.click(screen.getByRole('button', { name: 'Send to Bring!' }))
    await waitFor(() => expect(navigations).toEqual([BRING_DEEPLINK]))

    const [call] = api.to('/api/bring')
    const body = call.body as { title: string; lines: string[]; servings: number; lang: string }
    expect(body.servings).toBe(1)
    expect(body.lang).toBe('en')
    expect(body.title).toMatch(/December/)
    expect([...body.lines].sort()).toEqual(['Olive oil (3 tbsp)', 'Onion (3)'])
    expect(call.headers['cf-turnstile-response']).toBeTruthy() // Bring! export needs Turnstile
    // exportedAt is recorded
    await waitFor(async () => expect((await db.shoppingLists.toArray())[0].exportedAt).toBeTypeOf('number'))
  })

  it('one tap from the pantry check: builds the merged list, sends it, opens the deeplink and stays on the List tab', async () => {
    const api = mockApi({ '/api/bring': { json: { pageUrl: 'https://meal.example.test/bring/x.sig', deeplink: BRING_DEEPLINK } } })
    const { user } = renderApp()
    await skipThursday(user)
    await user.click(screen.getByRole('button', { name: 'Shop' }))
    const check = await screen.findByRole('dialog', { name: 'Still got these?' })
    await user.click(within(check).getByRole('button', { name: 'One week fewer' })) // these tests plan one week
    await user.click(within(check).getByRole('button', { name: 'We’re out of Olive oil' }))
    await user.click(within(check).getByRole('button', { name: 'Send to Bring!' }))
    await waitFor(() => expect(navigations).toEqual([BRING_DEEPLINK]))

    const body = api.to('/api/bring')[0].body as { lines: string[]; servings: number }
    expect(body.servings).toBe(1)
    expect([...body.lines].sort()).toEqual(['Olive oil (3 tbsp)', 'Onion (3)', 'Spinach (300 g)'])
    expect(await screen.findByRole('heading', { name: 'List', level: 1 })).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Still got these?' })).toBeNull())
    expect(await screen.findByRole('button', { name: 'Tick Onion' })).toBeTruthy()
    await waitFor(async () => expect((await db.shoppingLists.toArray())[0].exportedAt).toBeTypeOf('number'))
  })

  it('when the backend fails, the list stays and a message offers copying', async () => {
    mockApi({ '/api/bring': { status: 500, json: { error: 'server_error' } } })
    const { user } = renderApp()
    await shopThisWeek(user)
    await user.click(screen.getByRole('button', { name: 'Send to Bring!' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(navigations).toEqual([])
    expect(screen.getByRole('button', { name: 'Tick Onion' })).toBeTruthy()
  })
})
