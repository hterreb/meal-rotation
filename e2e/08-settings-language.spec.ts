// Journey 8: Settings -> Deutsch. The UI switches to German and the choice survives a reload.
import { BOARD_SEED, dayCard, expect, test } from './fixtures'

test('switching to Deutsch translates the UI and persists', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Week' })).toBeVisible()

  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByLabel('Language').selectOption({ label: 'Deutsch' })

  await expect(page.getByRole('dialog', { name: 'Einstellungen' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await page.getByRole('button', { name: 'Schließen' }).click()

  await expect(page.getByRole('navigation').getByRole('button', { name: 'Woche' })).toBeVisible()
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Rezepte' })).toBeVisible()
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Vorrat' }).or(page.getByRole('navigation').getByRole('button', { name: 'Speisekammer' }))).toBeVisible()
  await expect(page.getByRole('group', { name: 'Ansicht' }).getByRole('button', { name: 'Woche' })).toBeVisible() // This week / Rotation switch
  await expect(page.getByRole('button', { name: 'Einkaufen', exact: true })).toBeVisible()
  await expect(dayCard(page, 'Montag', 'Spinach lasagne')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Woche' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(page.getByRole('group', { name: 'Ansicht' }).getByRole('button', { name: 'Woche' })).toBeVisible() // This week / Rotation switch
})

test('the Back gesture closes the topmost sheet, not the app', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  const weekTab = page.getByRole('navigation').getByRole('button', { name: 'Week' })
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await page.getByRole('button', { name: 'Settings' }).click()
  await settings.getByRole('button', { name: 'Privacy policy' }).click()
  const privacy = page.getByRole('dialog', { name: /Privacy/ })
  await expect(privacy).toBeVisible()

  await page.goBack() // Privacy closes, Settings stays
  await expect(privacy).toBeHidden()
  await expect(settings).toBeVisible()
  await page.goBack() // Settings closes, the app stays
  await expect(settings).toBeHidden()
  await expect(weekTab).toBeVisible()

  // Closing by tap removes the history entry again, so the next Back is not swallowed.
  await page.getByRole('button', { name: 'Settings' }).click()
  await settings.getByRole('button', { name: 'Close' }).click()
  await expect(settings).toBeHidden()
  await expect.poll(() => page.evaluate(() => (history.state as { sheet?: boolean } | null)?.sheet ?? false)).toBe(false)
  await expect(weekTab).toBeVisible()
})

test('the install prompt Chrome sent at page load still shows in Settings', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  // Chrome fires this once, early, before anyone opens Settings.
  await page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: () => Promise.resolve() })
    window.dispatchEvent(e)
  })
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('button', { name: 'Install', exact: true }).click()
  await expect(settings.getByRole('button', { name: 'Install', exact: true })).toBeHidden()
})
