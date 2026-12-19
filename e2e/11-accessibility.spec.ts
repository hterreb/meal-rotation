// Journey 11: axe-core finds no WCAG 2.2 A/AA violations on onboarding and on the five tabs, in light and dark mode.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { BOARD_SEED, dayCard, expect, test } from './fixtures'

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze()
  // Map to rule id + offending selectors so a failure says what to fix.
  expect(violations.map((v) => ({ rule: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))).toEqual([])
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme })

    test('onboarding', async ({ page }) => {
      await page.goto('/')
      await page.getByRole('heading', { level: 1 }).first().waitFor()
      await expectNoViolations(page)
    })

    for (const tab of ['Week', 'Recipes', 'Pantry', 'Leftovers', 'List']) {
      test(`${tab} tab`, async ({ page, openSeeded }) => {
        await openSeeded(BOARD_SEED)
        await page.getByRole('navigation').getByRole('button', { name: tab }).click()
        await expectNoViolations(page)
      })
    }
  })
}

test('text follows the text-size setting up to 200%', async ({ page, openSeeded }) => {
  const long = 'Slow-roasted aubergine with tahini, pomegranate and herbed flatbread'
  await openSeeded({
    ...BOARD_SEED,
    recipes: [{ title: long, time: 50, effort: 'normal', servings: 4, days: [1], lines: [['salt', 'salt']] }, ...(BOARD_SEED.recipes ?? []).slice(1)],
  })
  await page.addStyleTag({ content: 'html { font-size: 212.5% !important }' })
  for (const tab of ['Week', 'Recipes', 'Pantry', 'Leftovers', 'List']) {
    await page.getByRole('navigation').getByRole('button', { name: tab }).click()
    const size = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))
    expect(size, `${tab} body text`).toBeCloseTo(34, 0)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(overflow, `${tab} horizontal scroll`).toBeLessThanOrEqual(0)
    // All five tab buttons sit inside the viewport and no label is cut off.
    const fit = await page.locator('nav.tabs .tab').evaluateAll((els) => els.every((el) => { const r = el.getBoundingClientRect(); const s = el.querySelector('span')!; return r.left >= 0 && r.right <= innerWidth + 0.5 && s.scrollWidth <= r.width + 0.5 }))
    expect(fit, `${tab} tab bar fits`).toBe(true)
  }
  // List (still open): the pinned footer holds Send to Bring! only, so it leaves the list readable.
  const footer = await page.locator('.ls-actions').evaluate((el) => el.getBoundingClientRect().height / innerHeight)
  expect(footer, 'List pinned footer share of the screen').toBeLessThan(0.25)
  await page.getByRole('navigation').getByRole('button', { name: 'Week' }).click()
  const title = dayCard(page, 'Monday').locator('.card-title')
  await expect(title).toContainText('Slow-roasted')
  const { height, line } = await title.evaluate((el) => ({ height: el.getBoundingClientRect().height, line: parseFloat(getComputedStyle(el).lineHeight) }))
  expect(height, 'day-card title wraps to two lines').toBeGreaterThan(line * 1.5)
})
