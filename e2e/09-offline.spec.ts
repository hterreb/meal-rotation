// Journey 9: offline. After the first load the service worker serves the app; network features explain themselves.
import { BOARD_SEED, dayCard, expect, test } from './fixtures'

test('app loads offline; import, scan and Bring! explain they need a connection', async ({ page, context, api, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  // Wait until the service worker is active (the precache is complete by then). A first load is not
  // controlled by it, so reload once online and wait until it is.
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)

  api.offline = true
  await context.setOffline(true)
  await page.reload()

  // The shell and the local data are there.
  await expect(page.getByRole('navigation')).toBeVisible()
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()

  // Import from a link: fails with the offline explanation, typing it in stays possible.
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: 'From a link' }).click()
  const sheet = page.getByRole('dialog', { name: 'Import from a link' })
  await sheet.getByLabel('Recipe link').fill('https://example.test/x')
  await sheet.getByRole('button', { name: 'Import recipe' }).click()
  await expect(sheet.getByRole('alert')).toContainText('Import needs a connection')
  await expect(sheet.getByRole('button', { name: 'Type it in instead' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Close' }).click()

  // Pantry scan is disabled with a note.
  await page.getByRole('navigation').getByRole('button', { name: 'Pantry' }).click()
  await expect(page.getByRole('button', { name: 'Scan', exact: true })).toBeDisabled()
  await expect(page.getByText('Scanning needs a connection. Your list works offline.')).toBeVisible()

  // List: built offline, Send to Bring! disabled, copy still possible.
  await page.getByRole('navigation').getByRole('button', { name: 'List' }).click()
  await expect(page.getByRole('region', { name: 'Meat & fish' })).toBeVisible() // Thursday's chicken; Tuesday is over
  await expect(page.getByRole('button', { name: 'Send to Bring!' })).toBeDisabled()
  await expect(page.getByText(/Bring! needs a connection/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy as text' })).toBeEnabled()

  // Back online: the buttons come back.
  api.offline = false
  await context.setOffline(false)
  await expect(page.getByRole('button', { name: 'Send to Bring!' })).toBeEnabled()
  await page.getByRole('navigation').getByRole('button', { name: 'Pantry' }).click()
  await expect(page.getByRole('button', { name: 'Scan', exact: true })).toBeEnabled()
})
