// Journey 17: the week board (audit N27, N28, N29, N35): how many days fit, no cut title, the quiet card, the grouped day menu,
// "Eat next" and the rotation hint. Fixed clock: Wednesday 16 Dec 2026.
import AxeBuilder from '@axe-core/playwright'
import type { BrowserContext, Page } from '@playwright/test'
import { BOARD_SEED, dayCard, expect, test, toast } from './fixtures'

const MONDAY = new Date('2026-12-14T10:00:00+01:00')

/** Onboard on a Monday, so each starter dinner gets its day. */
async function onboard(page: Page, context: BrowserContext) {
  await context.clock.setFixedTime(MONDAY)
  await page.goto('/')
  for (const step of [2, 3, 4]) {
    await page.getByRole('button', { name: /^(Next|Weiter)$/ }).click()
    await expect(page.locator('.onb-step')).toContainText(` ${step} `) // the pantry step saves first; a tap meanwhile does nothing
  }
  await page.getByRole('button', { name: /^(Start planning|Los geht’s)$/ }).click()
  await expect(page.locator('.days .card-title')).toHaveCount(7)
}

async function on(page: Page, context: BrowserContext, day: number) {
  await context.clock.setFixedTime(new Date(`2026-12-${day}T10:00:00+01:00`))
  await page.reload()
  await expect(page.locator('.days .card-title')).toHaveCount(7)
}

/** A wide font: the system font of Linux and of some phones needs more room than the one of macOS. */
const wideFont = (page: Page) => page.addStyleTag({ content: ':root { --font-text: Verdana, "DejaVu Sans", sans-serif !important }' })

const fullyVisible = (page: Page) =>
  page.evaluate(() => {
    const floor = document.querySelector('.dock')!.getBoundingClientRect().top
    return [...document.querySelectorAll('.days .day')].filter((d) => {
      const r = d.getBoundingClientRect()
      return r.top >= 0 && r.bottom <= floor
    }).length
  })
const cutTitles = (page: Page) =>
  page.locator('.days .card-title').evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth).map((e) => e.textContent))

for (const { width, height, days } of [{ width: 390, height: 844, days: 5 }, { width: 360, height: 740, days: 4 }]) {
  test(`at least ${days} of 7 starter days are fully visible at ${width} x ${height}`, async ({ page, context }) => {
    await page.setViewportSize({ width, height })
    await onboard(page, context)
    for (const day of [14, 16, 20]) {
      await on(page, context, day)
      expect(await fullyVisible(page), `today is ${day} Dec`).toBeGreaterThanOrEqual(days)
    }
  })
}

for (const locale of ['en-GB', 'de-DE']) {
  test.describe(locale, () => {
    test.use({ locale })
    test('no starter title is cut at 390 px, whichever day is today', async ({ page, context }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await onboard(page, context)
      for (let day = 14; day <= 20; day++) {
        await on(page, context, day)
        expect(await cutTitles(page), `today is ${day} Dec`).toEqual([])
        await wideFont(page)
        expect(await cutTitles(page), `today is ${day} Dec, wide font`).toEqual([])
      }
    })
  })
}

test("only today's dinner has the tick; a past dinner counts as cooked and can be corrected", async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await expect(dayCard(page, 'Monday', 'Cooked')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Cooked, / })).toHaveCount(0) // Wednesday is free

  await page.getByRole('button', { name: 'Menu for Spinach lasagne' }).click()
  const menu = page.getByRole('dialog', { name: 'Spinach lasagne' })
  await expect(menu.getByRole('button', { name: 'Any left over?' })).toBeVisible()
  await expect(menu.getByRole('button', { name: 'Something else…' })).toBeVisible()
  await menu.getByRole('button', { name: 'Not cooked' }).click()
  await expect(dayCard(page, 'Monday', 'Not cooked')).toBeVisible()
  await toast(page, 'marked as not cooked').getByRole('button', { name: 'Undo' }).click()
  await expect(dayCard(page, 'Monday', 'Spinach lasagne.*, Cooked')).toBeVisible()
})

test('the day menu has three named groups; Show another recipe works with one recipe per weekday, with Undo', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await page.getByRole('button', { name: 'Menu for Lemon chicken' }).click()
  const menu = page.getByRole('dialog', { name: 'Lemon chicken' })
  for (const group of ['Cook', 'Move', 'Not this day']) await expect(menu.getByRole('list', { name: group })).toBeVisible()
  await menu.getByRole('button', { name: 'Amount: normal' }).click()
  await page.getByRole('dialog', { name: 'How much Lemon chicken?' }).getByRole('button', { name: 'Double' }).click()
  await expect(dayCard(page, 'Thursday', 'cooking 2 times')).toBeVisible()

  await page.getByRole('button', { name: 'Menu for Lemon chicken' }).click()
  await menu.getByRole('button', { name: 'Show another recipe' }).click()
  const done = toast(page, 'planned for Thursday')
  await expect(done).toBeVisible()
  await expect(dayCard(page, 'Thursday', 'Lemon chicken')).toHaveCount(0)
  await done.getByRole('button', { name: 'Undo' }).click()
  await expect(dayCard(page, 'Thursday', 'Lemon chicken')).toBeVisible()
})

/** Put rows into the database and reload. */
async function put(page: Page, rows: Record<string, unknown[]>) {
  await page.evaluate(async (rows) => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('meal-rotation')
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    })
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(Object.keys(rows), 'readwrite')
      for (const [store, list] of Object.entries(rows)) for (const row of list) tx.objectStore(store).put(row)
      tx.oncomplete = () => res()
      tx.onerror = () => rej(tx.error)
    })
    db.close()
  }, rows)
  await page.reload()
  await expect(page.getByRole('navigation')).toBeVisible()
}

const LEFTOVER = {
  leftovers: [{ id: 'l1', batchId: 'b1', title: 'Chilli', place: 'fridge', portionsLeft: 2, cookedOn: '2026-12-15', storedOn: '2026-12-15', eatBy: '2026-12-18', eatByOrigin: 'guidance' }],
}
const LAST_WEEK = { weekPlans: [{ weekStart: '2026-12-07', stage: 'past', closed: true, reviewedOn: '2026-12-14', days: [{ weekday: 1, recipeId: 'r1', status: 'planned' }] }] }

test('Eat next offers the soonest leftover and goes once it is planned; then the rotation hint shows', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await put(page, { ...LEFTOVER, ...LAST_WEEK })
  await expect(page.getByText('Eat next: Chilli')).toBeVisible()
  await expect(page.getByText('2 portions, by Friday')).toBeVisible()
  await expect(page.locator('.banner')).toHaveCount(1) // never two
  await page.getByRole('button', { name: 'Plan it' }).click()
  await page.getByRole('dialog', { name: 'Plan Chilli on' }).getByRole('button', { name: /^Friday/ }).click()
  await expect(dayCard(page, 'Friday', 'Chilli')).toBeVisible()
  await expect(page.getByText('Eat next: Chilli')).toHaveCount(0)
  await expect(page.getByText('Lemon chicken every Thursday?')).toBeVisible()
})

test('the rotation hint adds a second recipe to the weekday, and closing it hides it for good', async ({ page, openSeeded }) => {
  await openSeeded(BOARD_SEED)
  await expect(dayCard(page, 'Thursday', 'Lemon chicken')).toBeVisible()
  await expect(page.locator('.banner')).toHaveCount(0) // no week is over yet
  await put(page, LAST_WEEK)
  await expect(page.getByText('Lemon chicken every Thursday?')).toBeVisible()
  await page.getByRole('button', { name: 'Add one' }).click()
  await page.getByRole('dialog', { name: 'Add to Thursday' }).getByRole('button', { name: 'Chickpea dal' }).click()
  await expect(toast(page, 'Chickpea dal added to Thursday')).toBeVisible()
  // Thursday has two now: the next one-recipe weekday is past, so there is no hint.
  await expect(page.locator('.banner')).toHaveCount(0)
  await toast(page, 'added to Thursday').getByRole('button', { name: 'Undo' }).click()
  await page.getByRole('button', { name: 'Close this hint' }).click()
  await expect(page.locator('.banner')).toHaveCount(0)
  await page.reload()
  await expect(dayCard(page, 'Thursday', 'Lemon chicken')).toBeVisible()
  await expect(page.locator('.banner')).toHaveCount(0)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme })
    test(`axe: the board with a banner and the day menu (${colorScheme})`, async ({ page, openSeeded }) => {
      await openSeeded(BOARD_SEED)
      await put(page, { ...LEFTOVER, ...LAST_WEEK })
      const none = async () => {
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
        expect(violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))).toEqual([])
      }
      await expect(page.getByText('Eat next: Chilli')).toBeVisible()
      await none()
      await page.getByRole('button', { name: 'Menu for Spinach lasagne' }).click()
      await expect(page.getByRole('dialog', { name: 'Spinach lasagne' })).toBeVisible()
      await none()
    })
  })
}

test('the header and the dock wrap at 200% text and cut nothing', async ({ page, openSeeded }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await openSeeded({ ...BOARD_SEED, language: 'de' })
  await page.addStyleTag({ content: 'html { font-size: 212.5% !important }' })
  await page.getByRole('button', { name: 'Zur nächsten Woche' }).click()
  await wideFont(page)
  const clipped = await page
    .locator('.week-nav button, .week-nav .app-head-sub, .dock button')
    .evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().width > 1 && (e.getBoundingClientRect().right > innerWidth + 0.5 || e.scrollWidth > e.clientWidth + 1)).map((e) => e.outerHTML.slice(0, 120)))
  expect(clipped).toEqual([])
})
