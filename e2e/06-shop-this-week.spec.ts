// Journey 6: Shop this week -> "Still got these?" -> list by aisle -> Copy as text -> Send to Bring! (mocked deeplink).
import { BOARD_SEED, BRING_DEEPLINK, dayCard, expect, test } from './fixtures'

test('pantry check, list grouped by aisle, copy and Bring! hand-off', async ({ page, api, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()

  await page.getByRole('button', { name: 'Shop this week' }).click()

  // Only the week's ingredients that are in the pantry are asked about; everything else goes straight to the list.
  const check = page.getByRole('dialog', { name: 'Still got these?' })
  await expect(check.getByRole('group', { name: 'Still got Olive oil?' })).toBeVisible()
  await expect(check.getByRole('group', { name: 'Still got Salt?' })).toBeVisible()
  await expect(check.getByRole('group', { name: /Still got Spinach\?/ })).toHaveCount(0)
  await check.getByRole('group', { name: 'Still got Olive oil?' }).getByRole('button', { name: 'No' }).click()
  await check.getByRole('group', { name: 'Still got Salt?' }).getByRole('button', { name: 'Yes' }).click()
  await check.getByRole('button', { name: 'Build my list' }).click()

  // List tab, grouped by aisle in shop order
  await expect(page.getByRole('navigation').getByRole('button', { name: 'List' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'List', level: 1 })).toBeVisible()
  const produce = page.getByRole('region', { name: 'Fruit & vegetables' })
  await expect(produce.getByRole('button', { name: 'Tick Spinach' })).toBeVisible()
  await expect(produce.getByRole('button', { name: 'Tick Lime' })).toBeVisible()
  await expect(produce.getByRole('button', { name: 'Tick Tomatoes' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Dairy & eggs' }).getByRole('button', { name: 'Tick Parmesan' })).toBeVisible()
  // Olive oil was answered "No" so it is on the list; Salt stays in stock so it is not.
  await expect(page.getByRole('region', { name: 'Oils, vinegar & sauces' }).getByRole('button', { name: 'Tick Olive oil' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tick Salt' })).toHaveCount(0)
  await expect(produce.getByText(/For Spinach lasagne/)).toBeVisible()
  const headings = await page.getByRole('heading', { level: 2 }).allTextContents()
  expect(headings).toEqual(['Fruit & vegetables', 'Meat & fish', 'Dairy & eggs', 'Oils, vinegar & sauces'])

  // Items can be ticked and added without Bring!
  await page.getByRole('button', { name: 'Tick Lime' }).click()
  await expect(page.getByRole('button', { name: 'Untick Lime' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Untick Lime' }).click()
  await page.getByLabel('Add an item').fill('Coffee')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Tick Coffee' })).toBeVisible()

  // Copy as text
  await page.getByRole('button', { name: 'Copy as text' }).click()
  await expect(page.getByText('Copied. Paste it anywhere.')).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toMatch(/Spinach/)
  expect(text).toMatch(/Coffee/)
  expect(text).not.toMatch(/Salt/)

  // Send to Bring!: backend call, then the deeplink opens
  const deeplink = page.waitForRequest((r) => r.url().startsWith('https://api.getbring.com/rest/bringrecipes/deeplink'))
  await page.getByRole('button', { name: 'Send to Bring!' }).click()
  expect((await deeplink).url()).toBe(BRING_DEEPLINK)
  const [call] = api.callsTo('/api/bring')
  expect(call.body).toMatchObject({ lang: 'en', servings: 1 })
  expect((call.body as { lines: string[] }).lines.join('\n')).toMatch(/Spinach/)
  expect(call.headers['cf-turnstile-response']).toBeUndefined() // Bring! export needs no Turnstile
})
