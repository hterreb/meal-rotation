// Journey 15: Settings -> Backup. Save a file, clear the data, restore it; restore on a new phone (empty browser); and the iOS share sheet.
import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { BOARD_SEED, dayCard, expect, NOW, PNG, test } from './fixtures'

const openSettings = async (page: Page) => {
  await page.getByRole('button', { name: 'Settings' }).click()
  return page.getByRole('dialog', { name: 'Settings' })
}

/** Give recipe r1 a picture, or read it back, or empty every store. */
const idb = (page: Page, action: 'addPicture' | 'picture' | 'clear', png: number[] = []) =>
  page.evaluate(
    async ([action, png]) => {
      const req = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
      const db = await req(indexedDB.open('meal-rotation'))
      const tx = db.transaction([...db.objectStoreNames], 'readwrite')
      const done = new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error) })
      let out: unknown
      if (action === 'clear') {
        for (const name of db.objectStoreNames) if (name !== 'settings') tx.objectStore(name).clear()
      } else {
        const recipe = await req(tx.objectStore('recipes').get('r1'))
        if (action === 'addPicture') tx.objectStore('recipes').put({ ...recipe, image: new Blob([new Uint8Array(png as number[])], { type: 'image/png' }) })
        else {
          const image = recipe.image as Blob
          out = [image.type, [...new Uint8Array(await image.arrayBuffer())]]
        }
      }
      await done
      db.close()
      return out
    },
    [action, png] as const,
  )

test('saves a backup, and restores it after the data is gone', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await idb(page, 'addPicture', [...PNG])

  let settings = await openSettings(page)
  await expect(settings.getByText('Last backup: never')).toBeVisible()
  const download = page.waitForEvent('download')
  await settings.getByRole('button', { name: 'Save a backup' }).press('Enter')
  const path = await (await download).path()
  await expect(settings.getByText(/Last backup: 16 December 2026/)).toBeVisible()
  await expect(settings.getByRole('status').filter({ hasText: 'Backup saved.' })).toBeVisible()
  expect(JSON.parse(await readFile(path, 'utf8')).tables.recipes).toHaveLength(5)

  await idb(page, 'clear')
  await page.reload()
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toHaveCount(0)

  settings = await openSettings(page)
  const pick = async () => {
    const chooser = page.waitForEvent('filechooser')
    await settings.getByRole('button', { name: 'Restore a backup' }).click()
    await (await chooser).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: await readFile(path) })
  }
  await pick()
  const confirm = page.getByRole('alertdialog', { name: 'Restore this backup?' })
  await expect(confirm).toContainText('16 December 2026')
  await expect(confirm).toContainText('5 recipes')
  await expect(confirm).toContainText('replaces all data')
  const { violations } = await new AxeBuilder({ page }).include('[role=alertdialog]').analyze()
  expect(violations).toEqual([])
  await page.keyboard.press('Escape') // cancel: nothing happens
  await expect(confirm).toBeHidden()

  await pick()
  await confirm.getByRole('button', { name: 'Replace my data' }).click()
  await page.getByRole('alertdialog', { name: 'Backup restored' }).getByRole('button', { name: 'OK' }).click()
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()
  expect(await idb(page, 'picture')).toEqual(['image/png', [...PNG]])
})

test('a new phone: restore in an empty browser after its onboarding', async ({ page, openSeeded, browser, baseURL }) => {
  await openSeeded(BOARD_SEED)
  await idb(page, 'addPicture', [...PNG])
  const download = page.waitForEvent('download')
  await (await openSettings(page)).getByRole('button', { name: 'Save a backup' }).click()
  const buffer = await readFile(await (await download).path())

  // Its own storage, so the app starts with onboarding, which adds starter recipes.
  const phone = await browser.newContext({ baseURL, locale: 'en-GB', timezoneId: 'Europe/Berlin' })
  await phone.clock.setFixedTime(NOW)
  const fresh = await phone.newPage()
  await fresh.goto('/')
  for (let step = 0; step < 3; step++) await fresh.getByRole('button', { name: 'Next' }).click()
  await fresh.getByRole('button', { name: 'Start planning' }).click()
  await expect(dayCard(fresh, 'Wednesday', 'Creamy tomato pasta')).toBeVisible()

  const chooser = fresh.waitForEvent('filechooser')
  await (await openSettings(fresh)).getByRole('button', { name: 'Restore a backup' }).click()
  await (await chooser).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer })
  await fresh.getByRole('alertdialog', { name: 'Restore this backup?' }).getByRole('button', { name: 'Replace my data' }).click()
  await fresh.getByRole('alertdialog', { name: 'Backup restored' }).getByRole('button', { name: 'OK' }).click()

  await expect(dayCard(fresh, 'Monday', 'Spinach lasagne')).toBeVisible()
  await expect(dayCard(fresh, 'Wednesday', 'Creamy tomato pasta')).toHaveCount(0)
  expect(await idb(fresh, 'picture')).toEqual(['image/png', [...PNG]])
  await phone.close()
})

test('a file that is no backup changes nothing', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  const settings = await openSettings(page)
  const chooser = page.waitForEvent('filechooser')
  await settings.getByRole('button', { name: 'Restore a backup' }).click()
  await (await chooser).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"recipes":[]}') })
  await expect(settings.getByRole('status').filter({ hasText: 'not a Meal Chaser backup' })).toBeVisible()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
})

test('installed on iOS: the share sheet, and no date when it is cancelled', async ({ page, openSeeded }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone)', configurable: true })
    const media = window.matchMedia.bind(window)
    window.matchMedia = (q) => (q === '(display-mode: standalone)' ? ({ ...media(q), matches: true }) as MediaQueryList : media(q))
    // Cancelled, then "the tap is too old", then shared.
    const outcomes = ['AbortError', 'NotAllowedError', '']
    Object.assign(navigator, {
      canShare: () => true,
      share: async () => {
        const name = outcomes.shift()
        if (name) throw new DOMException('share', name)
      },
    })
  })
  await openSeeded(BOARD_SEED)
  const settings = await openSettings(page)
  const save = settings.getByRole('button', { name: 'Save a backup' })
  await save.click()
  await expect(settings.getByRole('status').filter({ hasText: 'Working' })).toHaveCount(0)
  await expect(settings.getByText('Last backup: never')).toBeVisible()
  await save.click()
  await expect(settings.getByText('The file is ready.')).toBeVisible()
  await expect(settings.getByText('Last backup: never')).toBeVisible()
  await save.click()
  await expect(settings.getByText(/Last backup: 16 December 2026/)).toBeVisible()
})
