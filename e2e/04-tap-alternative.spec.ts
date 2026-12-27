// Journey 4: every drag has a tap alternative (WCAG 2.2.5.7): the card menu offers Move or swap, No cooking this day, Take off the plan.
import { BOARD_SEED, dayCard, expect, test, toast } from './fixtures'

test.beforeEach(async ({ openSeeded, page }) => {
  await openSeeded(BOARD_SEED)
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()
})

test('Move to a free day', async ({ page }) => {
  await page.getByRole('button', { name: 'Menu for Spinach lasagne' }).click()
  await page.getByRole('button', { name: 'Move or swap…' }).click()
  const move = page.getByRole('dialog', { name: 'Move Spinach lasagne to' })
  await move.getByRole('button', { name: /^Wednesday/ }).click()

  await expect(dayCard(page, 'Wednesday', 'Spinach lasagne')).toBeVisible()
  await expect(dayCard(page, 'Monday', 'Free day')).toBeVisible()
  await expect(toast(page, 'Spinach lasagne moved to Wednesday')).toBeVisible()
})

test('Swap with another planned day', async ({ page }) => {
  await page.getByRole('button', { name: 'Menu for Spinach lasagne' }).click()
  await page.getByRole('button', { name: 'Move or swap…' }).click()
  await page.getByRole('dialog', { name: 'Move Spinach lasagne to' }).getByRole('button', { name: /^Tuesday/ }).click()

  await expect(dayCard(page, 'Monday', 'Fish tacos')).toBeVisible()
  await expect(dayCard(page, 'Tuesday', 'Spinach lasagne')).toBeVisible()
  await expect(toast(page, 'swapped')).toBeVisible()
})

test('Skip, then Undo on the toast', async ({ page }) => {
  await page.getByRole('button', { name: 'Menu for Spinach lasagne' }).click()
  await page.getByRole('dialog', { name: 'Spinach lasagne' }).getByRole('button', { name: 'No cooking this day' }).click()

  await expect(dayCard(page, 'Monday', 'No cooking')).toBeVisible()
  await toast(page, 'Monday skipped').getByRole('button', { name: 'Undo' }).click()
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()
})

test('Remove empties the day but keeps the recipe in the library', async ({ page }) => {
  await page.getByRole('button', { name: 'Menu for Fish tacos' }).click()
  await page.getByRole('dialog', { name: 'Fish tacos' }).getByRole('button', { name: 'Take off the plan' }).click()
  await expect(dayCard(page, 'Tuesday', 'Free day')).toBeVisible()
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await expect(page.getByRole('button', { name: /Fish tacos/ })).toBeVisible()
})

test('the tray card menu offers a day to plan it on', async ({ page }) => {
  await page.getByRole('button', { name: /^Favourites/, expanded: false }).click()
  await page.getByRole('region', { name: 'Favourites' }).getByRole('button', { name: 'Menu for Chickpea dal', exact: true }).click()
  await page.getByRole('dialog', { name: 'Plan Chickpea dal on' }).getByRole('button', { name: /^Friday/ }).click()
  await expect(dayCard(page, 'Friday', 'Chickpea dal')).toBeVisible()
})

test('Escape closes the menu without a change', async ({ page }) => {
  await page.getByRole('button', { name: 'Menu for Spinach lasagne' }).click()
  await expect(page.getByRole('dialog', { name: 'Spinach lasagne' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()
})
