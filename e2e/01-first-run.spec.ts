// Journey 1: first run. Onboarding steps with the starter recipes, then the Week tab with the week filled.
import { expect, test } from './fixtures'

test('onboarding seeds the staples and the starter recipes, and the week is filled', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByText('Step 1 of 4')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Welcome to Meal Chaser' })).toBeVisible()

  // The practice magnet: tap puts dinner on Monday, tap again lifts it. Nothing is saved.
  const practice = page.locator('.onb-card')
  await expect(practice).toHaveAccessibleName('Free day. Try it: put Pasta with pesto on Monday')
  await practice.click()
  await expect(practice).toHaveAccessibleName('Pasta with pesto, Monday. Lift it off again')
  await expect(page.getByRole('status')).toHaveText('Pasta with pesto is on Monday. Tap again to lift it off.')
  await practice.click()
  await expect(practice).toHaveAccessibleName(/^Free day/)
  await page.getByRole('button', { name: 'Next' }).click()

  await expect(page.getByText('Step 2 of 4')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What do you keep at home?' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Salt' })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Salt' }).uncheck()
  await page.getByRole('button', { name: 'Next' }).click()

  await expect(page.getByText('Step 3 of 4')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'How long do you cook?' })).toBeVisible()
  await page.getByRole('button', { name: 'Next' }).click()

  await expect(page.getByText('Step 4 of 4')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Your first week' })).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(7)
  await expect(page.getByRole('link', { name: 'BBC Good Food' })).toHaveAttribute('href', /bbcgoodfood\.com/)
  await page.getByRole('checkbox', { name: /^Sausage and potato tray bake/ }).uncheck()
  await page.getByRole('button', { name: 'Start planning' }).click()

  // Week tab: the ticked starters sit on their days from today on, Friday has none.
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Week' })).toHaveAttribute('aria-current', 'page')
  // The clock is a Wednesday: the starters of Monday and Tuesday wait for their next turn (audit N34).
  await expect(page.getByRole('group', { name: /^Wednesday\b.*Creamy tomato pasta/ })).toBeVisible()
  await expect(page.getByRole('group', { name: /^Monday\b.*Free day/ })).toBeVisible()
  await expect(page.getByRole('group', { name: /^Friday\b.*Sausage/ })).toHaveCount(0)

  // Recipes tab: the appliance filter narrows the grid to the air-fryer salmon.
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  const filter = page.getByRole('group', { name: 'Appliance' })
  await filter.getByRole('button', { name: 'Air fryer' }).click()
  await expect(filter.getByRole('button', { name: 'Air fryer' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.r-card')).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Air-fryer lemon salmon/ })).toBeVisible()
  await filter.getByRole('button', { name: 'All' }).click()
  await expect(page.locator('.r-card')).toHaveCount(6)

  // The pantry carries the staples that stayed ticked, not the one that was unticked.
  await page.getByRole('navigation').getByRole('button', { name: 'Pantry' }).click()
  await expect(page.getByRole('switch', { name: /^Olive oil: In stock/ })).toBeVisible()
  await expect(page.getByRole('switch', { name: /^Salt:/ })).toHaveCount(0)
})

test('Skip finishes onboarding at once', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByText('Drag a favourite onto a day.')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('navigation')).toBeVisible() // onboarding is not shown again
})

test('the practice magnet works by keyboard', async ({ page }) => {
  await page.goto('/')
  const practice = page.locator('.onb-card')
  await practice.focus()
  await page.keyboard.press('Enter')
  await expect(practice).toHaveAccessibleName(/^Pasta with pesto, Monday/)
  await page.keyboard.press('Space')
  await expect(practice).toHaveAccessibleName(/^Free day/)
})
