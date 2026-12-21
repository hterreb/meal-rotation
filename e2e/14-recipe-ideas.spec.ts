// Journey 14: recipe ideas -> import a copied link, Android share hint, share target from another tab.
import { expect, test } from './fixtures'

const LINK = 'https://example.test/pad-thai'
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'

async function openIdeas(page: import('@playwright/test').Page) {
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: 'Find recipe ideas' }).click()
  return page.getByRole('dialog', { name: 'Recipe ideas' })
}

test('the paste button imports the copied link at once', async ({ page, api, openSeeded }) => {
  await openSeeded({ recipes: [], suggestionsOn: false })
  const sheet = await openIdeas(page)
  await expect(sheet.getByText('Found one? Copy its link, then tap Import copied link.')).toBeVisible()
  await page.evaluate((u) => navigator.clipboard.writeText(`Look: ${u}`), LINK)
  await sheet.getByRole('button', { name: 'Import copied link' }).click()
  await expect(page.getByRole('dialog', { name: 'Check the recipe' }).getByLabel('Title')).toHaveValue('Mocked Pad Thai')
  expect(api.callsTo('/api/import/url')[0].body).toMatchObject({ url: LINK })
})

test('an empty clipboard shows a message and no import starts', async ({ page, api, openSeeded }) => {
  await openSeeded({ recipes: [], suggestionsOn: false })
  const sheet = await openIdeas(page)
  await page.evaluate(() => navigator.clipboard.writeText('no link here'))
  const btn = sheet.getByRole('button', { name: 'Import copied link' })
  await btn.click()
  await expect(sheet.getByRole('status')).toHaveText("No link copied. Copy the recipe's link first.")
  expect(api.callsTo('/api/import/url')).toHaveLength(0)
  const box = await btn.boundingBox()
  expect(box!.height).toBeGreaterThanOrEqual(44)
})

test.describe('on Android', () => {
  test.use({ userAgent: ANDROID_UA })
  test('the hint points to Share, then Meal Chaser', async ({ page, openSeeded }) => {
    await openSeeded({ recipes: [], suggestionsOn: false })
    const sheet = await openIdeas(page)
    await expect(sheet.getByText('Found one? Tap Share, then Meal Chaser. The recipe opens here, ready to import.')).toBeVisible()
  })
})

test('a shared link opens the link import on the Recipes tab, also from another tab', async ({ page, api, openSeeded }) => {
  await openSeeded({ recipes: [], suggestionsOn: false })
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Week' })).toBeVisible()
  // The app sits on the Week tab with the share arriving as a new navigation, as the Android share target does.
  await page.goto(`/?share&url=${encodeURIComponent(LINK)}`)
  await expect(page.getByRole('dialog', { name: 'Check the recipe' }).getByLabel('Title')).toHaveValue('Mocked Pad Thai')
  expect(api.callsTo('/api/import/url')[0].body).toMatchObject({ url: LINK })
  await page.getByRole('dialog', { name: 'Check the recipe' }).getByRole('button', { name: 'Save recipe' }).click()
  await page.getByRole('dialog', { name: 'Recipe saved' }).getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeVisible()
})

const KNOWN = { title: 'Known Soup', sourceUrl: LINK }

test('a copied link that is already in the library opens that recipe', async ({ page, api, openSeeded }) => {
  await openSeeded({ recipes: [KNOWN], suggestionsOn: false })
  const sheet = await openIdeas(page)
  await page.evaluate((u) => navigator.clipboard.writeText(u), LINK)
  await sheet.getByRole('button', { name: 'Import copied link' }).click()
  await expect(page.getByRole('dialog', { name: 'Known Soup' })).toBeVisible()
  expect(api.callsTo('/api/import/url')).toHaveLength(0)
})

test('a shared link that is already in the library opens that recipe', async ({ page, api, openSeeded }) => {
  await openSeeded({ recipes: [KNOWN], suggestionsOn: false })
  await page.goto(`/?share&url=${encodeURIComponent(LINK)}`)
  await expect(page.getByRole('dialog', { name: 'Known Soup' })).toBeVisible()
  expect(api.callsTo('/api/import/url')).toHaveLength(0)
})
