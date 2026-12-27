// Journey 6: Shop this week -> "Still got these?" -> list by aisle -> Copy as text -> Send to Bring! (mocked deeplink).
import { BOARD_SEED, BRING_DEEPLINK, PNG, dayCard, expect, test } from './fixtures'

test('pantry check, list grouped by aisle, copy and Bring! hand-off', async ({ page, api, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()

  await page.getByRole('button', { name: 'Shop', exact: true }).click()

  // Only the week's ingredients that are in the pantry are asked about; everything else goes straight to the list.
  const check = page.getByRole('dialog', { name: 'Still got these?' })
  await expect(check.getByRole('button', { name: 'We’re out of Olive oil' })).toHaveAttribute('aria-pressed', 'false')
  await expect(check.getByRole('button', { name: 'We’re out of Salt' })).toBeVisible()
  await expect(check.getByRole('button', { name: /We’re out of Spinach/ })).toHaveCount(0)
  await check.getByRole('button', { name: 'We’re out of Olive oil' }).click()
  await check.getByRole('button', { name: 'Build my list' }).click()

  // List tab, grouped by aisle in shop order
  await expect(page.getByRole('navigation').getByRole('button', { name: 'List' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'List', level: 1 })).toBeVisible()
  const produce = page.getByRole('region', { name: 'Fruit & vegetables' })
  await expect(produce.getByRole('button', { name: 'Tick Spinach' })).toBeVisible()
  await expect(produce.getByRole('button', { name: 'Tick Lime' })).toBeVisible()
  await expect(produce.getByRole('button', { name: 'Tick Tomatoes' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Dairy & eggs' }).getByRole('button', { name: 'Tick Parmesan' })).toBeVisible()
  // Olive oil was marked as out, so it is on the list; Salt stays in stock so it is not.
  await expect(page.getByRole('region', { name: 'Oils, vinegar & sauces' }).getByRole('button', { name: 'Tick Olive oil' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tick Salt' })).toHaveCount(0)
  await expect(produce.getByText(/For Spinach lasagne/)).toBeVisible()
  const headings = await page.getByRole('heading', { level: 2 }).allTextContents()
  expect(headings).toEqual(['Fruit & vegetables', 'Meat & fish', 'Dairy & eggs', 'Oils, vinegar & sauces'])

  // Items can be ticked and added without Bring!
  await page.getByRole('button', { name: 'Tick Lime' }).click()
  await expect(page.getByRole('button', { name: 'Tick Lime', pressed: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Tick Lime', pressed: true }).click()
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
  expect(call.headers['cf-turnstile-response']).toBe('e2e-token') // Bring! export needs Turnstile
})

test('the sheet names the days it shops for, starting with the number from Settings', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await expect(settings.getByLabel('Weeks to shop for')).toHaveValue('2')
  await settings.getByLabel('Weeks to shop for').selectOption('3')
  await settings.getByRole('button', { name: 'Close' }).click()

  await page.getByRole('button', { name: 'Shop', exact: true }).click()
  const check = page.getByRole('dialog', { name: 'Still got these?' })
  const stepper = check.getByRole('group', { name: 'Weeks to cover' })
  await expect(stepper).toContainText('3 weeks')
  // From today (Wednesday), not from Monday, to the last Sunday.
  const days = check.locator('.ls-days')
  await expect(days).toHaveAttribute('aria-live', 'polite')
  await expect(days).toHaveText(/^Shop for Wed,? 16 Dec to Sun,? 3 Jan$/)
  await check.getByRole('button', { name: 'One week fewer' }).click()
  await expect(days).toHaveText(/^Shop for Wed,? 16 Dec to Sun,? 27 Dec$/)

  // The count sits in the middle between minus and plus, on the same line.
  const box = async (l: typeof stepper) => (await l.boundingBox())!
  const [bar, count, minus] = [await box(stepper), await box(stepper.locator('span')), await box(check.getByRole('button', { name: 'One week fewer' }))]
  expect(Math.abs(count.x + count.width / 2 - (bar.x + bar.width / 2))).toBeLessThan(2)
  expect(Math.abs(count.y + count.height / 2 - (minus.y + minus.height / 2))).toBeLessThan(2)
})

test('a photo marks what it found as at home and leaves the rest as it was', async ({ page, api, openSeeded }) => {
  api.set('/api/scan', { json: { finds: [{ itemId: 'olive_oil', confidence: 0.95 }] } })
  await openSeeded(BOARD_SEED)
  await page.getByRole('button', { name: 'Shop', exact: true }).click()
  const check = page.getByRole('dialog', { name: 'Still got these?' })
  const oil = check.getByRole('button', { name: 'We’re out of Olive oil' })
  const salt = check.getByRole('button', { name: 'We’re out of Salt' })
  await oil.click()
  await salt.click()
  await expect(salt).toHaveAttribute('aria-pressed', 'true')
  await check.getByTestId('ls-photo').setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG })
  await expect(check.getByText(/^Found 1 of them/)).toBeVisible()
  // The mocked scan finds olive oil: no longer out, and marked as seen. Salt is not in the photo.
  await expect(oil).toHaveAttribute('aria-pressed', 'false')
  await expect(check.getByRole('listitem').filter({ hasText: 'Olive oil' })).toContainText('Seen in your photo')
  await expect(salt).toHaveAttribute('aria-pressed', 'true')
  await expect(check.getByText('Seen in your photo')).toHaveCount(1)
})
