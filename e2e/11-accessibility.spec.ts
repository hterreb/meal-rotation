// Journey 11: axe-core finds no WCAG 2.2 A/AA violations on onboarding and on the four tabs, in light and dark mode.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { BOARD_SEED, expect, test } from './fixtures'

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

    for (const tab of ['Week', 'Recipes', 'Pantry', 'List']) {
      test(`${tab} tab`, async ({ page, openSeeded }) => {
        await openSeeded(BOARD_SEED)
        await page.getByRole('navigation').getByRole('button', { name: tab }).click()
        await expectNoViolations(page)
      })
    }
  })
}
