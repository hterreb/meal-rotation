// Journey 13: weeks ahead and history (weeks spec §4-§7). Fixed clock: Wednesday 16 Dec 2026, week starts Monday.
// Next week = Monday 21 Dec: lasagne (Mon), tacos (Tue), chicken (Thu) come from the rotation; Wed, Fri, Sat, Sun are free days.
import type { Page } from '@playwright/test'
import { BOARD_SEED, dayCard, expect, test } from './fixtures'

const next = (page: Page) => page.getByRole('button', { name: 'Go to the next week' })
const prev = (page: Page) => page.getByRole('button', { name: 'Go to the previous week' })
const title = (page: Page, text: string) => expect(page.getByRole('heading', { level: 1 })).toContainText(text)
const toastText = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text })

/** Put a closed past week (7 Dec) into the database, then reload. */
async function seedPastWeek(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('meal-rotation')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    })
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(['weekPlans'], 'readwrite')
      tx.objectStore('weekPlans').put({
        weekStart: '2026-12-07', stage: 'past', closed: true,
        days: [{ weekday: 1, recipeId: 'r1', status: 'planned' }, { weekday: 2, recipeId: 'r2', status: 'planned' }],
      })
      tx.oncomplete = () => res()
      tx.onerror = () => rej(tx.error)
    })
    db.close()
  })
  await page.reload()
  await expect(page.getByRole('navigation')).toBeVisible()
}

test.beforeEach(async ({ openSeeded, page }) => {
  await openSeeded(BOARD_SEED)
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()
})

test('next week opens filled from the rotation, without a connection', async ({ page, api }) => {
  api.offline = true
  await title(page, 'This week')
  await next(page).click()
  await title(page, 'Next week')
  const monday = dayCard(page, 'Monday', 'Spinach lasagne')
  await expect(monday).toBeVisible()
  // The note shows once above the board; each card still names it for screen readers.
  await expect(monday).toHaveAccessibleName(/From your rotation\. It may still move\./)
  await expect(page.getByText('From your rotation. It may still move.')).toHaveCount(1)
  await expect(dayCard(page, 'Tuesday', 'Fish tacos')).toBeVisible()
  await expect(dayCard(page, 'Thursday', 'Lemon chicken')).toBeVisible()
  await expect(dayCard(page, 'Wednesday', 'Free day')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Shop next week' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cooked, Spinach lasagne' })).toHaveCount(0)
  // Back to now in one tap.
  await page.getByRole('button', { name: 'This week', exact: true }).click()
  await title(page, 'This week')
})

test('fix a forecast day through its menu, then release it', async ({ page }) => {
  await next(page).click()
  await page.getByRole('button', { name: 'Menu for Spinach lasagne' }).click()
  await page.getByRole('button', { name: 'Keep on this day' }).click()
  await expect(toastText(page, 'Monday stays as it is')).toBeVisible()
  await page.getByRole('button', { name: 'Menu for Spinach lasagne' }).click()
  await expect(page.getByRole('button', { name: 'Keep on this day' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Let it move again' }).click()
  await expect(toastText(page, 'Monday can move again')).toBeVisible()
  await page.getByRole('button', { name: 'Menu for Spinach lasagne' }).click()
  await expect(page.getByRole('button', { name: 'Keep on this day' })).toBeVisible()
})

test('move a card to another week through its menu', async ({ page }) => {
  await page.getByRole('button', { name: 'Menu for Lemon chicken' }).click()
  await page.getByRole('button', { name: 'Move to another week…' }).click()
  await page.getByRole('button', { name: 'Next week', exact: true }).click()
  await page.getByRole('button', { name: /^Wednesday/ }).click()
  await expect(toastText(page, /Lemon chicken moved to Wednesday, Next week/)).toBeVisible()
  await expect(dayCard(page, 'Thursday', 'Lemon chicken')).toHaveCount(0)
  await next(page).click()
  await expect(dayCard(page, 'Wednesday', 'Lemon chicken')).toBeVisible()
})

test('mark a date as away: the day is skipped', async ({ page }) => {
  await next(page).click()
  await page.getByRole('button', { name: 'Week menu' }).click()
  await page.getByRole('button', { name: 'We’re away…' }).click()
  const sheet = page.getByRole('dialog', { name: 'Away' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Save' }).click()
  await expect(toastText(page, 'Marked 1 day as away')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Monday, No cooking' })).toBeVisible()
  await page.getByRole('button', { name: 'This week', exact: true }).click()
  await title(page, 'This week')
})

test('a past week: the weekly question is answered with Yes, last week is flat and has no tray', async ({ page }) => {
  await seedPastWeek(page)
  await expect(page.getByText('Is last week right?')).toBeVisible()
  await page.getByRole('button', { name: 'Yes, all right' }).click()
  await expect(page.getByText('Is last week right?')).toHaveCount(0)
  await prev(page).click()
  await title(page, 'Last week')
  await expect(page.getByRole('button', { name: 'Shop', exact: true })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Favourites' })).toBeHidden()
  await expect(prev(page)).toBeDisabled()
  await page.getByRole('button', { name: 'This week', exact: true }).click()
  await title(page, 'This week')
})

test('holding a dragged card at the right edge flips to next week; dropping moves it there', async ({ page }) => {
  const card = dayCard(page, 'Thursday', 'Lemon chicken')
  const b = (await card.boundingBox())!
  const vw = page.viewportSize()!.width
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2 + 10, b.y + b.height / 2 - 10, { steps: 4 })
  await page.mouse.move(vw - 6, b.y + b.height / 2, { steps: 10 })
  await page.mouse.move(vw - 5, b.y + b.height / 2, { steps: 2 })
  await title(page, 'Next week')
  const wed = page.locator('.day[data-weekday="3"]')
  const w = (await wed.boundingBox())!
  await page.mouse.move(w.x + w.width / 2, w.y + w.height / 2, { steps: 10 })
  await page.mouse.up()
  await expect(toastText(page, /Lemon chicken moved to Wednesday, Next week/)).toBeVisible()
  await expect(dayCard(page, 'Wednesday', 'Lemon chicken')).toBeVisible()
})

test('the header and view switch stay put from week to week, and the dates sit on the second line', async ({ page }) => {
  await seedPastWeek(page)
  await expect(dayCard(page, 'Monday', 'Spinach lasagne')).toBeVisible()
  const box = async (sel: string) => (await page.locator(sel).first().boundingBox())!
  const head = () => box('.week-nav')
  const measure = async () => ({ next: await box('.nav-arrow--next'), prev: await box('.nav-arrow--prev'), seg: await box('.week-nav .seg'), head: await head() })
  const first = await measure()
  const steps: Array<[string, string]> = [['Next week', '21 to 27 Dec'], ['In 2 weeks', '28 Dec to 3 Jan'], ['In 3 weeks', '4 to 10 Jan']]
  for (const [name, dates] of steps) {
    await next(page).click()
    await title(page, name)
    await expect(page.locator('.week-nav-sub')).toContainText(dates)
    expect(await measure()).toEqual(first)
  }
  for (const name of ['In 2 weeks', 'Next week', 'This week']) {
    await prev(page).click()
    await title(page, name)
    expect(await measure()).toEqual(first)
  }
  await prev(page).click()
  await title(page, 'Last week')
  await expect(page.locator('.week-nav-sub')).toContainText('7 to 13 Dec')
  expect(await measure()).toEqual(first)
})

for (const lang of ['en', 'de'] as const) {
  for (const width of [360, 375, 390, 412, 430, 479, 480]) {
    test(`no title is clipped and row two does not overlap (${lang}, ${width} px)`, async ({ page, openSeeded }) => {
      await page.setViewportSize({ width, height: 844 })
      await openSeeded({ ...BOARD_SEED, language: lang })
      await seedPastWeek(page)
      const checks = async () => {
        const r = await page.evaluate(() => {
          const t = document.querySelector('.week-nav .display')!
          const boxes = ['.nav-arrow--prev', '.nav-arrow--next', '.week-nav-sub .app-head-sub', '.today-btn']
            .map((s) => document.querySelector(s)?.getBoundingClientRect())
            .filter((b): b is DOMRect => !!b)
          const sub = document.querySelector('.week-nav-sub')!.getBoundingClientRect()
          const sp = document.querySelector('.week-nav-sub .app-head-sub') as HTMLElement
          return { clipped: t.scrollWidth > t.clientWidth, subClipped: sp.scrollWidth > sp.clientWidth, boxes: boxes.map((b) => [b.left, b.right]), subRight: sub.right, subLeft: sub.left }
        })
        expect(r.clipped).toBe(false)
        expect(r.subClipped).toBe(false)
        for (let i = 1; i < r.boxes.length; i++) expect(r.boxes[i][0]).toBeGreaterThanOrEqual(r.boxes[i - 1][1])
        expect(r.boxes.at(-1)![1]).toBeLessThanOrEqual(r.subRight + 0.5)
      }
      await page.locator('.nav-arrow--prev').click()
      await checks()
      for (let i = 0; i < 5; i++) {
        await page.locator('.nav-arrow--next').click()
        await checks()
      }
      // Worst German title: 12 weeks ahead.
      for (let i = 0; i < 9; i++) await page.locator('.nav-arrow--next').click()
      await checks()
    })
  }
}
