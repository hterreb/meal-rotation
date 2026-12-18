// Journey 10: recipe photos. Link import brings the page photo, the photo can be changed (Choose photo) and
// is downscaled before it is stored; picture import lets you pick which photo is the recipe photo.
import { readFileSync } from 'node:fs'
import { expect, IMPORTED_RECIPE, test } from './fixtures'
import type { Page } from '@playwright/test'

const SHOTS = process.env.T31_SHOTS // optional folder for screenshots
const REAL = process.env.T31_IMG // optional real JPEG for the mocked page photo

/** A JPEG made in the browser, so no binary fixture is needed. */
async function makeJpeg(page: Page, w: number, h: number, hue: number): Promise<Buffer> {
  const b64 = await page.evaluate(async ([w, h, hue]) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d')!
    g.fillStyle = `hsl(${hue} 60% 55%)`
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#fff'
    g.fillRect(w / 4, h / 4, w / 2, h / 2)
    const blob: Blob = await new Promise((r) => c.toBlob((x) => r(x!), 'image/jpeg', 0.9))
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let s = ''
    for (const x of bytes) s += String.fromCharCode(x)
    return btoa(s)
  }, [w, h, hue])
  return Buffer.from(b64, 'base64')
}

async function storedImage(page: Page, title: string): Promise<{ type: string; w: number; h: number; bytes: number } | null> {
  return page.evaluate(async (t) => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('meal-rotation')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    })
    const all: { title: string; image?: Blob }[] = await new Promise((res) => {
      const q = db.transaction('recipes').objectStore('recipes').getAll()
      q.onsuccess = () => res(q.result)
    })
    const img = all.find((r) => r.title === t)?.image
    if (!img) return null
    const bmp = await createImageBitmap(img)
    return { type: img.type, w: bmp.width, h: bmp.height, bytes: img.size }
  }, title)
}

test('link import shows the page photo; Choose photo replaces it, downscaled', async ({ page, api, openSeeded }) => {
  await openSeeded({ recipes: [], suggestionsOn: false })
  const pagePhoto = REAL ? readFileSync(REAL) : await makeJpeg(page, 1800, 1200, 20)
  api.set('/api/import/url', { json: { recipe: { ...IMPORTED_RECIPE, image: { base64: pagePhoto.toString('base64'), contentType: 'image/jpeg' } } } })

  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: 'From a link' }).click()
  const sheet = page.getByRole('dialog', { name: 'Import from a link' })
  await sheet.getByLabel('Recipe link').fill('https://example.test/pad-thai')
  await sheet.getByRole('button', { name: 'Import recipe' }).click()

  const review = page.getByRole('dialog', { name: 'Check the recipe' })
  await expect(review.locator('img.r-pic')).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/t31-link-review.png` })

  // Change it through "Choose photo" with a big fixture image.
  const big = await makeJpeg(page, 3000, 2000, 200)
  await review.locator('input[type=file]:not([capture])').setInputFiles({ name: 'big.jpg', mimeType: 'image/jpeg', buffer: big })
  await expect(review.getByRole('button', { name: 'Remove photo' })).toBeVisible()
  await expect(review.getByRole('button', { name: 'Take photo' })).toBeVisible()
  await expect(review.locator('input[capture="environment"]')).toHaveCount(1)
  await review.getByRole('button', { name: 'Save recipe' }).click()
  await page.getByRole('dialog', { name: 'Recipe saved' }).getByRole('button', { name: 'Done' }).click()

  await expect.poll(() => storedImage(page, 'Mocked Pad Thai')).toMatchObject({ type: 'image/jpeg' })
  const stored = (await storedImage(page, 'Mocked Pad Thai'))!
  expect(Math.max(stored.w, stored.h)).toBeLessThanOrEqual(1200)
  expect(stored.bytes).toBeLessThan(big.length)

  await expect(page.locator('.r-grid img.r-card-pic')).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/t31-grid.png` })
  await page.getByRole('button', { name: /Mocked Pad Thai/ }).click()
  await expect(page.locator('img.r-hero')).toBeVisible()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/t31-detail.png` })
})

test('picture import: the first photo is the recipe photo, another can be picked, or none', async ({ page, openSeeded }) => {
  await openSeeded({ recipes: [], suggestionsOn: false })
  await page.getByRole('navigation').getByRole('button', { name: 'Recipes' }).click()
  await page.getByRole('button', { name: 'Add recipe' }).click()
  await page.getByRole('button', { name: 'From a photo' }).click()
  const sheet = page.getByRole('dialog', { name: 'Import from a photo' })
  const a = await makeJpeg(page, 800, 600, 10)
  const b = await makeJpeg(page, 800, 600, 120)
  await sheet.locator('input[type=file]:not([capture])').setInputFiles([
    { name: 'a.jpg', mimeType: 'image/jpeg', buffer: a },
    { name: 'b.jpg', mimeType: 'image/jpeg', buffer: b },
  ])
  await sheet.getByRole('button', { name: 'Read the recipe' }).click()

  const review = page.getByRole('dialog', { name: 'Check the recipe' })
  await expect(review.locator('img.r-pic')).toBeVisible()
  const first = review.getByRole('button', { name: 'Use photo 1 as the recipe photo' })
  const second = review.getByRole('button', { name: 'Use photo 2 as the recipe photo' })
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await second.click()
  await expect(second).toHaveAttribute('aria-pressed', 'true')
  await expect(first).toHaveAttribute('aria-pressed', 'false')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/t31-picture-review.png` })

  await review.getByRole('button', { name: 'Remove photo' }).click()
  await expect(review.locator('img.r-pic')).toHaveCount(0)
  await review.getByRole('button', { name: 'Save recipe' }).click()
  await page.getByRole('dialog', { name: 'Recipe saved' }).getByRole('button', { name: 'Done' }).click()
  expect(await storedImage(page, 'Mocked Pad Thai')).toBeNull()
})
