// Journey 7: pantry toggles (out items sort to the top) and the photo scan (mocked) with its review screen.
import { BOARD_SEED, expect, PNG, test } from './fixtures'

test('an item marked out moves to the top of the pantry', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await page.getByRole('navigation').getByRole('button', { name: 'Pantry' }).click()

  const rice = page.getByRole('switch', { name: /^Rice:/ })
  await expect(rice).toHaveAccessibleName('Rice: In stock. Tap to change.')
  await rice.click()

  await expect(rice).toHaveAccessibleName('Rice: Out. Tap to change.')
  const first = page.getByRole('region').first()
  await expect(first).toHaveAccessibleName('Out')
  await expect(first.getByRole('switch', { name: /^Rice:/ })).toBeVisible()

  await rice.click() // and back
  await expect(page.getByRole('region', { name: 'Out' })).toHaveCount(0)
})

test('scan: photos -> review -> confirm adds the ticked items only', async ({ page, api, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await page.getByRole('navigation').getByRole('button', { name: 'Pantry' }).click()
  await expect(page.getByRole('switch', { name: /^Butter:/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Scan', exact: true }).click()
  const scan = page.getByRole('dialog', { name: 'Scan your shelves' })
  await expect(scan.getByText('Your photos are sent for recognition and deleted right after.')).toBeVisible()
  await scan.getByRole('button', { name: 'Got it' }).click()
  await expect(scan.getByText('Doors open, labels facing forward, lights on.')).toBeVisible()

  await scan.locator('input[type=file]:not([capture])').setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG })
  await expect(scan.getByText('1 of 6 photos')).toBeVisible()
  await scan.getByRole('button', { name: 'Scan', exact: true }).click()

  const review = page.getByRole('dialog', { name: 'What we found' })
  for (const name of ['Butter', 'Eggs', 'Lime']) await expect(review.getByRole('checkbox', { name })).not.toBeChecked() // nothing starts ticked
  await expect(review.getByText('Nothing changes until you confirm.')).toBeVisible()
  await expect(page.getByRole('switch', { name: /^Butter:/ })).toHaveCount(0) // nothing changed unseen
  await review.getByRole('checkbox', { name: 'Butter' }).check()
  await review.getByRole('checkbox', { name: 'Eggs' }).check()

  await review.getByRole('button', { name: 'Add 2 items' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('switch', { name: 'Butter: In stock. Tap to change.' })).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Eggs: In stock. Tap to change.' })).toBeVisible()
  await expect(page.getByRole('switch', { name: /^Lime:/ })).toHaveCount(0)

  expect(api.callsTo('/api/scan')).toHaveLength(1)
  expect(api.callsTo('/api/scan')[0].headers['cf-turnstile-response']).toBe('e2e-token')
})

test('scan: the privacy notice shows only before the first scan', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await page.getByRole('navigation').getByRole('button', { name: 'Pantry' }).click()
  await page.getByRole('button', { name: 'Scan', exact: true }).click()
  await page.getByRole('button', { name: 'Got it' }).click()
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Scan', exact: true }).click()
  await expect(page.getByText('Doors open, labels facing forward, lights on.')).toBeVisible()
  await expect(page.getByText('Before your first scan')).toHaveCount(0)
})
