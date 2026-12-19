// Journey 5: import from a link (mocked backend) -> review screen -> save.
import { expect, test } from './fixtures'

test('link import fills the review screen and saves the recipe', async ({ page, api, openSeeded }) => {
  await openSeeded({ recipes: [], suggestionsOn: false })
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: 'From a link' }).click()

  const sheet = page.getByRole('dialog', { name: 'Import from a link' })
  await sheet.getByLabel('Recipe link').fill('https://example.test/pad-thai')
  await sheet.getByRole('button', { name: 'Import recipe' }).click()

  // Review screen shows the mocked recipe, editable.
  const review = page.getByRole('dialog', { name: 'Check the recipe' })
  await expect(review.getByLabel('Title')).toHaveValue('Mocked Pad Thai')
  await expect(review.getByLabel('Servings')).toHaveValue('2')
  await expect(review.getByLabel('Total time (min)')).toHaveValue('25')
  await expect(review.getByLabel('Ingredient', { exact: true })).toHaveCount(4)
  await expect(review.getByLabel('Ingredient', { exact: true }).first()).toHaveValue('rice noodles')
  await review.getByLabel('Title').fill('Pad Thai (mine)')
  await review.getByRole('button', { name: 'Save recipe' }).click()

  await expect(page.getByRole('dialog', { name: 'Recipe saved' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Recipe saved' }).getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('button', { name: /Pad Thai \(mine\)/ })).toBeVisible()

  const [call] = api.callsTo('/api/import/url')
  expect(call.body).toMatchObject({ url: 'https://example.test/pad-thai', lang: 'en' })
  expect(call.headers['cf-turnstile-response']).toBe('e2e-token')
})

test('a failing import explains itself and offers typing it in', async ({ page, api, openSeeded }) => {
  api.set('/api/import/url', { status: 422, json: { error: 'no_recipe' } })
  await openSeeded({ recipes: [], suggestionsOn: false })
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: 'From a link' }).click()
  const sheet = page.getByRole('dialog', { name: 'Import from a link' })
  await sheet.getByLabel('Recipe link').fill('https://example.test/nothing')
  await sheet.getByRole('button', { name: 'Import recipe' }).click()

  await expect(sheet.getByRole('alert')).toContainText(/no recipe/i)
  await sheet.getByRole('button', { name: 'Type it in instead' }).click()
  await expect(page.getByRole('dialog', { name: 'Check the recipe' })).toBeVisible()
})

test('a copied link is offered as "From this link" and imports in one tap', async ({ page, api, openSeeded, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openSeeded({ recipes: [], suggestionsOn: false })
  await page.evaluate(() => navigator.clipboard.writeText('Look: https://example.test/pad-thai'))
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: /^From this link/ }).click()

  await expect(page.getByRole('dialog', { name: 'Check the recipe' }).getByLabel('Title')).toHaveValue('Mocked Pad Thai')
  const [call] = api.callsTo('/api/import/url')
  expect(call.body).toMatchObject({ url: 'https://example.test/pad-thai' })
})
