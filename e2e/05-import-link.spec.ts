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

test('closing the import sheet stops the import: nothing opens later (N22)', async ({ page, openSeeded }) => {
  await openSeeded({ recipes: [], suggestionsOn: false })
  let answer = () => {}
  const held = new Promise<void>((resolve) => { answer = resolve })
  await page.route('**/api/import/url', async (route) => {
    await held
    await route.fulfill({ json: { recipe: { title: 'Too late', ingredients: ['1 egg'], steps: [], tags: {} } } }).catch(() => {})
  })
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: 'From a link' }).click()
  const sheet = page.getByRole('dialog', { name: 'Import from a link' })
  await sheet.getByLabel('Recipe link').fill('https://example.test/slow')
  const sent = page.waitForRequest('**/api/import/url')
  await sheet.getByRole('button', { name: 'Import recipe' }).click()
  await sent
  const aborted = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/api/import/url'))
  await page.keyboard.press('Escape')
  await aborted
  answer()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the review screen asks before it discards an import (N23)', async ({ page, openSeeded }) => {
  await openSeeded({ recipes: [], suggestionsOn: false })
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: 'From a link' }).click()
  await page.getByRole('dialog', { name: 'Import from a link' }).getByLabel('Recipe link').fill('https://example.test/pad-thai')
  await page.getByRole('button', { name: 'Import recipe' }).click()
  const review = page.getByRole('dialog', { name: 'Check the recipe' })
  const ask = page.getByRole('alertdialog', { name: 'Discard without saving?' })

  const closeButton = review.getByRole('button', { name: 'Close' })
  await closeButton.click()
  await expect(ask.getByRole('button', { name: 'Keep editing' })).toBeFocused()
  await ask.getByRole('button', { name: 'Keep editing' }).click()
  await expect(closeButton).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(ask).toBeVisible()
  await page.keyboard.press('Escape') // closes the question only
  await expect(ask).toHaveCount(0)

  await page.goBack()
  await expect(ask).toBeVisible()
  await page.goBack() // Back again answers "keep editing"
  await expect(ask).toHaveCount(0)
  await expect(review).toBeVisible()

  await page.goBack()
  await ask.getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('an untouched empty form closes without a question; a typed one asks', async ({ page, openSeeded }) => {
  await openSeeded({ recipes: [], suggestionsOn: false })
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  const open = async () => {
    await page.getByRole('button', { name: 'Add recipe' }).click()
    await page.getByRole('button', { name: 'Type it in' }).click()
  }
  await open()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await open()
  await page.getByLabel('Title').fill('Soup')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog', { name: 'Discard without saving?' })).toBeVisible()
})

test('a server error is not reported as "no connection"; pasted text leaves only the link (N24, N26)', async ({ page, api, openSeeded, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  api.set('/api/import/url', { status: 500, json: { error: 'server_error' } })
  await openSeeded({ recipes: [], suggestionsOn: false })
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: 'From a link' }).click()
  const sheet = page.getByRole('dialog', { name: 'Import from a link' })
  await page.evaluate(() => navigator.clipboard.writeText('Look (https://example.test/pasta).'))
  await sheet.getByLabel('Recipe link').press('ControlOrMeta+v')
  await expect(sheet.getByLabel('Recipe link')).toHaveValue('https://example.test/pasta')
  await sheet.getByRole('button', { name: 'Import recipe' }).click()
  await expect(sheet.getByRole('alert')).toContainText('Something went wrong on our side')
})
