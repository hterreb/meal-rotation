// Journey 2: type a recipe in, find it in the Recipes grid, pin it to Thursday (the clock is fixed on Wednesday; a past day stays free), see it in This week.
import { expect, test } from './fixtures'

test('typed recipe reaches the grid, Thursday chip pins it, This week shows it', async ({ page, api, openSeeded }) => {
  await openSeeded({ recipes: [], suggestionsOn: false })

  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await expect(page.getByText('No recipes yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: 'Type it in' }).click()

  const review = page.getByRole('dialog', { name: 'Check the recipe' })
  await review.getByLabel('Title').fill('Weeknight chilli')
  await review.getByRole('button', { name: 'Add ingredient' }).click()
  await review.getByLabel('Amount').first().fill('400')
  await review.getByLabel('Unit').first().fill('g')
  await review.getByLabel('Ingredient', { exact: true }).first().fill('minced beef')
  await review.getByRole('button', { name: 'Add ingredient' }).click()
  await review.getByLabel('Ingredient', { exact: true }).nth(1).fill('onion')
  await review.getByLabel('Total time (min)').fill('40')
  await review.getByRole('button', { name: 'Save recipe' }).click()

  const saved = page.getByRole('dialog', { name: 'Recipe saved' })
  await expect(saved.getByText('Weeknight chilli')).toBeVisible()
  await saved.getByRole('button', { name: 'Done' }).click()

  // Grid
  await expect(page.getByRole('button', { name: /Weeknight chilli/ })).toBeVisible()
  expect(api.callsTo('/api/tags').length).toBeLessThanOrEqual(1) // optional AI help; mocked, never real

  // Detail: weekday chip
  await page.getByRole('button', { name: /Weeknight chilli/ }).click()
  const detail = page.getByRole('dialog', { name: 'Weeknight chilli' })
  const thursday = detail.getByRole('button', { name: 'Thursday' })
  await expect(thursday).toHaveAttribute('aria-pressed', 'false')
  await thursday.click()
  await expect(thursday).toHaveAttribute('aria-pressed', 'true')
  await detail.getByRole('button', { name: 'Close' }).click()

  // The rotation holds it on Thursday ...
  await page.getByRole('navigation').getByRole('button', { name: 'Week' }).click()
  await page.getByRole('button', { name: 'Rotation' }).click()
  await expect(page.getByRole('group', { name: /^Weeknight chilli/ })).toBeVisible()
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Week' }).click()

  // ... and This week shows it on Thursday (spec section 4 and 2: the chip puts it on Thursday's rotation).
  await expect(page.getByRole('group', { name: /^Thursday\b.*Weeknight chilli/ })).toBeVisible()
})
