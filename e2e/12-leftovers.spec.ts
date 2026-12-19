// Journey 12: leftovers and meal prep (feature spec: cook -> log -> eat-by -> plan -> eat). Fixed clock: Wednesday 16 Dec 2026.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { BOARD_SEED, dayCard, dragWithMouse, expect, test, toast } from './fixtures'

const SEED = {
  ...BOARD_SEED,
  // Lasagne is planned on today (Wednesday) instead of Monday.
  recipes: (BOARD_SEED.recipes ?? []).map((r) => (r.title === 'Spinach lasagne' ? { ...r, days: [3] } : r)),
}

const nav = (page: Page, tab: string) => page.getByRole('navigation').getByRole('button', { name: tab })
const leftoversView = async (page: Page) => {
  await nav(page, 'Leftovers').click()
}
const lasagneRow = (page: Page) => page.getByRole('listitem').filter({ hasText: 'Spinach lasagne' })
const leftoverTrayCard = (page: Page) => page.getByRole('region', { name: 'Favourites' }).locator('.tray-card-main').filter({ hasText: 'Leftovers' })

/** Tick Cooked on Wednesday, set portions, Save. */
async function logLeftover(page: Page, portions: number) {
  await dayCard(page, 'Wednesday', 'Spinach lasagne').getByRole('button', { name: 'Cooked, Spinach lasagne' }).click()
  const sheet = page.getByRole('dialog', { name: 'Any left over?' })
  for (let i = 0; i < portions; i++) await sheet.getByRole('button', { name: 'One portion more' }).click()
  await sheet.getByRole('button', { name: 'Save' }).click()
  await expect(sheet).toHaveCount(0)
}

test.beforeEach(async ({ openSeeded, page }) => {
  await openSeeded(SEED)
  await expect(dayCard(page, 'Wednesday', 'Spinach lasagne')).toBeVisible()
})

test('cooked tick logs 2 portions; Leftovers view shows Fridge and Eat by Saturday (Normal, 3 days)', async ({ page }) => {
  await logLeftover(page, 2)
  await leftoversView(page)
  const row = lasagneRow(page)
  await expect(row).toContainText('2 portions')
  await expect(row).toContainText('Fridge')
  await expect(row).toContainText('Eat by Sat')
})

test('Leftovers is a tab after Pantry; Pantry has no view switch', async ({ page }) => {
  const tabs = await page.getByRole('navigation').getByRole('button').allInnerTexts()
  expect(tabs).toEqual(['Week', 'Recipes', 'Pantry', 'Leftovers', 'List'])
  await nav(page, 'Pantry').click()
  await expect(page.getByRole('group', { name: 'View' })).toHaveCount(0)
  await nav(page, 'Leftovers').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Leftovers' })).toBeVisible()
  await expect(nav(page, 'Leftovers')).toHaveAttribute('aria-current', 'page')
})

test('tray card menu offers days up to Saturday; planning on Thursday adds nothing to the list', async ({ page }) => {
  await logLeftover(page, 2)
  await page.getByRole('button', { name: /^Favourites/, expanded: false }).click()
  await expect(leftoverTrayCard(page)).toBeVisible()
  // The leftover card comes first in the tray.
  await expect(page.getByRole('region', { name: 'Favourites' }).locator('.tray-card-main').first()).toContainText('Leftovers')

  await leftoverTrayCard(page).locator('xpath=following-sibling::button').click()
  const menu = page.getByRole('dialog', { name: 'Plan Spinach lasagne on' })
  await expect(menu.getByRole('button', { name: /^Saturday/ })).toBeVisible()
  await expect(menu.getByRole('button', { name: /^Sunday/ })).toHaveCount(0)
  await menu.getByRole('button', { name: /^Thursday/ }).click()

  const thursday = dayCard(page, 'Thursday', 'Spinach lasagne')
  await expect(thursday).toBeVisible()
  await expect(thursday).toContainText('Leftovers')
  await expect(thursday).toContainText('2 portions')
  await expect(thursday).toContainText('Fridge')

  // Thursday held Lemon chicken (chicken thighs, nothing else): its ingredients must not be on the list.
  await page.getByRole('button', { name: 'Shop this week' }).click()
  const check = page.getByRole('dialog', { name: 'Still got these?' })
  await check.getByRole('button', { name: 'One week fewer' }).click() // this week only: next week's forecast has Lemon chicken on Thursday
  await check.getByRole('button', { name: 'Build my list' }).click()
  await expect(page.getByRole('heading', { name: 'List', level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Fruit & vegetables' }).getByRole('button', { name: 'Tick Tomatoes' })).toBeVisible() // list is built (Tuesday tacos)
  await expect(page.getByRole('button', { name: /^Tick Chicken/ })).toHaveCount(0)
})

test('mouse drag onto Sunday is refused with "Too late"', async ({ page }) => {
  await logLeftover(page, 2)
  await page.getByRole('button', { name: /^Favourites/, expanded: false }).click()
  await dragWithMouse(page, leftoverTrayCard(page), dayCard(page, 'Sunday'))
  await expect(page.getByText('Too late for this one. Eat by Saturday.').first()).toBeAttached()
  await expect(dayCard(page, 'Sunday', 'Free day')).toBeVisible()
  await expect(page.getByRole('group', { name: /Leftovers/ })).toHaveCount(0)
  await expect(toast(page, 'planned')).toHaveCount(0)
})

test('Ate 1 lowers the portions; Throw away removes the row and Undo brings it back', async ({ page }) => {
  await logLeftover(page, 2)
  await leftoversView(page)
  const row = lasagneRow(page)
  await row.getByRole('button', { name: 'Ate 1' }).click()
  await expect(row).toContainText('1 portion')
  await expect(row).not.toContainText('2 portions')

  await row.getByRole('button', { name: 'Throw away' }).click()
  await expect(lasagneRow(page)).toHaveCount(0)
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click()
  await expect(lasagneRow(page)).toContainText('1 portion')
})

test('Strict (2 days in the fridge) gives Eat by Friday', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await expect(settings.getByRole('radio', { name: /^Normal/ })).toBeChecked()
  await expect(settings.getByText('not a guarantee that food is safe')).toBeVisible()
  await settings.getByRole('radio', { name: /^Strict/ }).click()
  await expect(settings.getByRole('radio', { name: /^Strict/ })).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(settings).toHaveCount(0)

  await logLeftover(page, 2)
  await leftoversView(page)
  await expect(lasagneRow(page)).toContainText('Eat by Fri')
})

test.describe('axe', () => {
  const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
  const noViolations = async (page: Page) => {
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze()
    expect(violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))).toEqual([])
  }
  test.use({ colorScheme: 'light' })

  test('Leftovers view with one leftover', async ({ page }) => {
    await logLeftover(page, 2)
    await leftoversView(page)
    await expect(lasagneRow(page)).toBeVisible()
    await noViolations(page)
  })

  test('"Any left over?" sheet', async ({ page }) => {
    await dayCard(page, 'Wednesday', 'Spinach lasagne').getByRole('button', { name: 'Cooked, Spinach lasagne' }).click()
    await expect(page.getByRole('dialog', { name: 'Any left over?' })).toBeVisible()
    await noViolations(page)
  })
})
