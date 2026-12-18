// Journey 1: first run. Onboarding steps, then an empty Week tab with the tray up and the drag hint.
import { expect, test } from './fixtures'

test('onboarding leads to an empty board with the tray open and the drag hint', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByText('Step 1 of 3')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Welcome to Meal Chaser' })).toBeVisible()
  await page.getByRole('button', { name: 'Next' }).click()

  await expect(page.getByText('Step 2 of 3')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What do you keep at home?' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Salt' })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Salt' }).uncheck()
  await page.getByRole('button', { name: 'Next' }).click()

  await expect(page.getByText('Step 3 of 3')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'How long do you cook?' })).toBeVisible()
  await page.getByRole('button', { name: 'Start planning' }).click()

  // Week tab, empty board
  await expect(page.getByText('Drag a favourite onto a day.')).toBeVisible()
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Week' })).toHaveAttribute('aria-current', 'page')
  const tray = page.getByRole('region', { name: 'Favourites' })
  await expect(tray.getByRole('button', { name: 'Hide favourites' })).toHaveAttribute('aria-expanded', 'true')
  await expect(tray.getByText('No favourites yet')).toBeVisible()
  await expect(page.getByRole('group', { name: /^Monday\b.*Free day/ })).toBeVisible()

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
